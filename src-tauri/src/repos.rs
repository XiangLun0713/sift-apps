//! Which repositories there are to choose from, and searches that never leave the ones you chose.

use crate::{
    config::Config,
    feature,
    github::{self, gh},
    pr::{is_name, is_repository},
    store::Store,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::thread;
use tauri::State;

feature![your_repos, known_repos, look_up_repo];

const PAGE: usize = 100;
/// Ten pages. Whoever has more can still type a name.
const PAGES: usize = 10;

/// Where the last answer is kept, so that the next choice starts with a list.
const KEPT: &str = "yours";

#[derive(Debug, PartialEq, Serialize, Deserialize)]
struct Yours {
    /// As `owner/name`, the one with the latest push first.
    repos: Vec<String>,
    /// GitHub has more than these.
    more: bool,
}

fn page(n: usize) -> Result<Vec<String>, String> {
    let url = format!("user/repos?sort=pushed&per_page={PAGE}&page={n}");
    let names = "[.[]|if .archived then \"\" else .full_name end]";
    let said = gh(&["api", &url, "--jq", names])?;
    serde_json::from_str(&said).map_err(|e| e.to_string())
}

/// An archived one keeps an empty place, so that a full page can be told from the last one.
fn yours(ask: impl Fn(usize) -> Result<Vec<String>, String> + Sync) -> Result<Yours, String> {
    let mut pages = vec![ask(1)?];
    if pages[0].len() >= PAGE {
        let rest: Vec<_> = thread::scope(|t| {
            let ask = &ask;
            let each: Vec<_> = (2..=PAGES).map(|n| t.spawn(move || ask(n))).collect();
            each.into_iter().map(|e| e.join().unwrap()).collect()
        });
        for found in rest {
            pages.push(found?);
        }
    }
    let more = pages.len() == PAGES && pages[PAGES - 1].len() >= PAGE;
    let mut repos = pages.concat();
    repos.retain(|r| !r.is_empty());
    Ok(Yours { repos, more })
}

fn keep(store: &Store, now: &Yours) -> Result<(), String> {
    store.put(
        KEPT,
        &serde_json::to_string(now).map_err(|e| e.to_string())?,
    )
}

fn kept(store: &Store) -> Option<Yours> {
    serde_json::from_str(&store.get(KEPT)?).ok()
}

fn ask_and_keep(
    store: &Store,
    ask: impl Fn(usize) -> Result<Vec<String>, String> + Sync,
) -> Result<Yours, String> {
    let now = yours(ask)?;
    // A list that is not kept is only slower the next time.
    let _ = keep(store, &now);
    Ok(now)
}

/// Only names, and only to choose from. Nothing in them is opened.
#[tauri::command(async)]
fn your_repos(store: State<'_, Store>) -> Result<Yours, String> {
    ask_and_keep(&store, page)
}

/// The names GitHub gave last time. It is not asked.
#[tauri::command(async)]
fn known_repos(store: State<'_, Store>) -> Option<Yours> {
    kept(&store)
}

/// The name of a repository as GitHub writes it, when you can reach it.
#[tauri::command(async)]
fn look_up_repo(name: String) -> Result<String, String> {
    let known = (name.split_once('/')).filter(|(o, n)| is_name(o) && is_repository(n));
    let Some((owner, repo)) = known else {
        return Err("Write it as owner/name".into());
    };
    let url = format!("repos/{owner}/{repo}");
    match gh(&["api", &url, "--jq", ".full_name"]) {
        Ok(found) => Ok(found.trim().into()),
        Err(e) if e.contains("HTTP 404") => {
            Err("You cannot reach this repository on GitHub. Check the name, or ask its owner for access.".into())
        }
        Err(e) => Err(format!("GitHub did not answer. {e}")),
    }
}

/// The name a repository has now. GitHub still answers to the old one after a rename.
pub fn repo_name(owner: &str, repo: &str) -> Result<String, String> {
    if !is_name(owner) || !is_repository(repo) {
        return Err("This is not a repository".into());
    }
    let url = format!("repos/{owner}/{repo}");
    Ok(gh(&["api", &url, "--jq", ".name"])?.trim().into())
}

/// GitHub refuses a search in which you can reach none of the repositories, such as after they were deleted.
fn unreachable(problem: &str) -> bool {
    problem.contains("cannot be searched")
}

/// Asks once for each scope and puts the answers together.
fn each(
    scopes: &[String],
    what: &str,
    ask: impl Fn(&str) -> Result<(String, Vec<Value>), String>,
) -> Result<(String, Vec<Value>), String> {
    let (mut me, mut all, mut problem) = (String::new(), Vec::new(), None);
    for scope in scopes {
        match ask(&format!("{what} {scope}")) {
            Ok((login, found)) => {
                me = login;
                all.extend(found);
            }
            // The others can still be shown.
            Err(e) if unreachable(&e) => problem = Some(e),
            Err(e) => return Err(e),
        }
    }
    match problem {
        Some(e) if me.is_empty() => Err(e),
        _ => Ok((me, all)),
    }
}

/// Everything a search finds in the repositories you allow. `fields` is a fragment `F`.
pub fn search(config: &Config, what: &str, fields: &str) -> Result<(String, Vec<Value>), String> {
    each(&config.scopes(), what, |q| github::search(q, fields))
}

/// The first page for each scope. The newest come first when `fields` has `updatedAt`.
pub fn latest(config: &Config, what: &str, fields: &str) -> Result<(String, Vec<Value>), String> {
    let (me, mut all) = each(&config.scopes(), what, |q| github::latest(q, fields))?;
    all.sort_by(|a, b| b["updatedAt"].as_str().cmp(&a["updatedAt"].as_str()));
    Ok((me, all))
}

const ASKS_YOU: &str = "is:pr is:open archived:false review-requested:@me";

/// The question and its searches: all that ask you, and then those Sift shows. Only their numbers are asked for.
fn counting(scopes: &[String]) -> (String, Vec<(String, String)>) {
    let everywhere = std::iter::once(ASKS_YOU.to_string());
    let vars: Vec<(String, String)> = everywhere
        .chain(scopes.iter().map(|s| format!("{ASKS_YOU} {s}")))
        .enumerate()
        .map(|(i, q)| (format!("q{i}"), q))
        .collect();
    let head: Vec<String> = vars.iter().map(|(k, _)| format!("${k}:String!")).collect();
    let body: String = (vars.iter())
        .map(|(k, _)| format!("{k}:search(query:${k},type:ISSUE,first:1){{issueCount}} "))
        .collect();
    (format!("query({}){{{body}}}", head.join(",")), vars)
}

/// GitHub counts all of them, so what Sift shows is taken off.
fn elsewhere(answer: &Value, searches: usize) -> Option<u64> {
    let count = |i: usize| answer["data"][format!("q{i}")]["issueCount"].as_u64();
    let shown: Option<u64> = (1..searches).map(count).sum();
    Some(count(0)?.saturating_sub(shown?))
}

/// How many PRs ask for your review in repositories you did not allow. No name, title or text of them comes here.
/// None while you were not asked for your list yet, or when it is empty.
pub fn missing(config: &Config) -> Result<Option<u64>, String> {
    let scopes = config.scopes();
    if config.repos.is_none() || scopes.is_empty() {
        return Ok(None);
    }
    let (query, vars) = counting(&scopes);
    let vars: Vec<(&str, &str)> = vars.iter().map(|(k, q)| (&**k, &**q)).collect();
    Ok(elsewhere(&github::graphql(&query, &vars)?, vars.len()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn every_page_is_read_and_an_archived_repository_is_left_out() {
        let full = |n: usize| {
            (0..PAGE)
                .map(|i| format!("acme/r{n}-{i}"))
                .collect::<Vec<_>>()
        };
        let two = yours(|n| {
            Ok(match n {
                1 => [full(1)[1..].to_vec(), vec![String::new()]].concat(),
                2 => vec!["globex/web".into()],
                _ => vec![],
            })
        })
        .unwrap();
        assert_eq!((two.repos.len(), two.more), (100, false));
        assert_eq!(two.repos[99], "globex/web");
        let many = yours(|n| Ok(full(n))).unwrap();
        assert_eq!((many.repos.len(), many.more), (PAGE * PAGES, true));
        let one = yours(|n| {
            if n == 1 {
                Ok(vec!["acme/web".into()])
            } else {
                panic!()
            }
        });
        assert_eq!(one.unwrap().repos, ["acme/web"]);
        assert!(
            yours(|n| if n == 3 {
                Err("offline".into())
            } else {
                Ok(full(n))
            })
            .is_err()
        );
    }

    #[test]
    fn the_last_list_is_there_at_once_and_a_broken_one_is_not() {
        let s = Store::memory();
        assert_eq!(kept(&s), None);
        for name in ["acme/web", "acme/api"] {
            let said = ask_and_keep(&s, |_| Ok(vec![name.into()])).unwrap();
            assert_eq!(said.repos, [name]);
            assert_eq!(kept(&s), Some(said));
        }
        // Without an answer the last one stays.
        assert!(ask_and_keep(&s, |_| Err("offline".into())).is_err());
        assert_eq!(kept(&s).unwrap().repos, ["acme/api"]);
        s.put(KEPT, "{ broken").unwrap();
        assert_eq!(kept(&s), None);
    }

    #[test]
    fn a_name_typed_by_hand_is_a_whole_name() {
        for bad in [
            "acme",
            "acme/",
            "/web",
            "acme/web/x",
            "acme/../user",
            "acme/a b",
            "acme/..",
        ] {
            assert_eq!(
                look_up_repo(bad.into()),
                Err("Write it as owner/name".into()),
                "{bad}"
            );
        }
    }

    #[test]
    fn a_long_list_is_asked_in_parts_and_an_empty_one_not_at_all() {
        let scopes = ["repo:acme/a".to_string(), "repo:acme/b".to_string()];
        let found = each(&scopes, "is:pr", |q| Ok(("robin".into(), vec![json!(q)])));
        let want = vec![json!("is:pr repo:acme/a"), json!("is:pr repo:acme/b")];
        assert_eq!(found, Ok(("robin".into(), want)));
        assert_eq!(
            each(&[], "is:pr", |_| panic!()),
            Ok((String::new(), vec![]))
        );
        let none = Config {
            repos: Some(vec![]),
            ..Config::default()
        };
        assert_eq!(missing(&none), Ok(None));
        assert_eq!(missing(&Config::default()), Ok(None));
    }

    #[test]
    fn a_deleted_repository_does_not_hide_the_others() {
        let scopes = ["repo:acme/gone".to_string(), "repo:acme/web".to_string()];
        let gone = "gh: The listed users and repositories cannot be searched either because";
        let ask = |q: &str| match q.contains("gone") {
            true => Err(gone.to_string()),
            false => Ok(("robin".into(), vec![json!(1)])),
        };
        assert_eq!(each(&scopes, "", ask), Ok(("robin".into(), vec![json!(1)])));
        assert!(each(&scopes[..1], "", ask).is_err());
        let offline = |q: &str| match q.contains("gone") {
            true => Err("offline".to_string()),
            false => ask(q),
        };
        assert!(each(&scopes, "", offline).is_err());
    }

    #[test]
    fn what_you_are_missing_is_only_a_number() {
        let (query, vars) = counting(&["repo:acme/a".into(), "repo:acme/b".into()]);
        assert!(!query.contains("nodes") && !query.contains("title") && !query.contains("acme"));
        assert_eq!(query.matches("issueCount").count(), 3);
        assert_eq!(vars[0], ("q0".into(), ASKS_YOU.into()));
        assert_eq!(vars[2].1, format!("{ASKS_YOU} repo:acme/b"));
        let said = |all: u64, a: u64, b: u64| {
            let n = |n: u64| json!({ "issueCount": n });
            json!({ "data": { "q0": n(all), "q1": n(a), "q2": n(b) } })
        };
        assert_eq!(elsewhere(&said(7, 4, 1), 3), Some(2));
        // GitHub counted them a moment apart.
        assert_eq!(elsewhere(&said(1, 1, 1), 3), Some(0));
        assert_eq!(elsewhere(&json!({}), 3), None);
    }
}
