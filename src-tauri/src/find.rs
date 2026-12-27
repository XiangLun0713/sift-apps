//! Finds any PR in the repositories you allow by its number, title, author or text.

use crate::{config::Config, github, pr::is_name, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashSet,
    thread,
    time::{SystemTime, UNIX_EPOCH},
};

mod filters;
mod parts;
pub use filters::filters;

const FIELDS: &str = "nodes{... on PullRequest{updatedAt number title state isDraft author{login} repository{name owner{login}}}}";
const MOST: usize = 25;
/// Searches that go out at once.
const AT_ONCE: usize = 5;
const DAY: u64 = 86_400;

#[derive(Debug, PartialEq, Serialize)]
pub struct Found {
    owner: String,
    repo: String,
    number: u64,
    title: String,
    author: String,
    /// open, draft, merged or closed.
    state: String,
}

/// A member, or a team as `org/team`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Person {
    login: String,
    name: String,
}

#[derive(Serialize, Deserialize)]
struct People {
    at: u64,
    all: Vec<Person>,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

/// Everyone in your organisations. A person's own account has no members.
pub fn people(store: &Store, owners: &[String]) -> Vec<Person> {
    let mut all: Vec<Person> = owners.iter().flat_map(|o| people_of(store, o)).collect();
    let mut seen = HashSet::new();
    all.retain(|p| seen.insert(p.login.clone()));
    all
}

/// Asked for once a day, because GitHub cannot search members by part of a name.
fn people_of(store: &Store, org: &str) -> Vec<Person> {
    let key = format!("people:2:{org}");
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let known: Option<People> = store.get(&key).and_then(|p| serde_json::from_str(&p).ok());
    if let Some(p) = known.as_ref().filter(|p| now < p.at + DAY) {
        return p.all.clone();
    }
    // An old list is better than none.
    let Ok(all) = members(org).and_then(|m| Ok([m, teams(org)?].concat())) else {
        return known.map(|p| p.all).unwrap_or_default();
    };
    let fresh = People { at: now, all };
    if let Ok(text) = serde_json::to_string(&fresh) {
        let _ = store.put(&key, &text);
    }
    fresh.all
}

fn teams(org: &str) -> Result<Vec<Person>, String> {
    let query = "query($o:String!){repositoryOwner(login:$o){... on Organization{teams(first:100){nodes{combinedSlug name}}}}}";
    let page = github::graphql(query, &[("o", org)])?;
    let found = page["data"]["repositoryOwner"]["teams"]["nodes"].as_array();
    Ok(found
        .into_iter()
        .flatten()
        .map(|t| Person {
            login: s(&t["combinedSlug"]).into(),
            name: s(&t["name"]).into(),
        })
        .collect())
}

fn members(org: &str) -> Result<Vec<Person>, String> {
    let query = "query($o:String!,$a:String){repositoryOwner(login:$o){... on Organization{membersWithRole(first:100,after:$a){pageInfo{hasNextPage endCursor} nodes{login name}}}}}";
    let (mut all, mut after) = (Vec::new(), None::<String>);
    loop {
        let mut vars = vec![("o", org)];
        if let Some(a) = &after {
            vars.push(("a", a));
        }
        let page = github::graphql(query, &vars)?;
        let found = &page["data"]["repositoryOwner"]["membersWithRole"];
        all.extend(
            found["nodes"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|p| Person {
                    login: s(&p["login"]).into(),
                    name: s(&p["name"]).into(),
                }),
        );
        after = found["pageInfo"]["endCursor"].as_str().map(str::to_string);
        if found["pageInfo"]["hasNextPage"] != true || after.is_none() {
            return Ok(all);
        }
    }
}

/// The people after `from:`, and the words that are left. A login that nobody in the organisation has is asked for
/// as it is, because someone from outside can write a PR too.
fn from<'a>(words: &[&'a str], people: &[Person]) -> Option<(Vec<String>, Vec<&'a str>)> {
    let named = |word: &str| {
        let (name, who) = word.split_once(':')?;
        let who = who.trim_start_matches('@').to_lowercase();
        (name.eq_ignore_ascii_case("from") && is_name(&who)).then_some(who)
    };
    let asked: Vec<String> = words.iter().filter_map(|w| named(w)).collect();
    let rest = words.iter().copied().filter(|w| named(w).is_none());
    let mut who: Vec<String> = Vec::new();
    for name in &asked {
        let known = people.iter().map(|p| &p.login);
        let fits: Vec<String> = (known.filter(|l| !l.contains('/')))
            .filter(|l| l.to_lowercase().contains(name))
            .cloned()
            .collect();
        match fits.iter().find(|l| l.eq_ignore_ascii_case(name)) {
            Some(exact) => who.push(exact.clone()),
            None if fits.is_empty() => who.push(name.clone()),
            None => who.extend(fits),
        }
    }
    (!who.is_empty()).then(|| (who, rest.collect()))
}

/// The people one of the words means, and the words that are left.
fn whose<'a>(words: &[&'a str], people: &[Person]) -> Option<(Vec<String>, Vec<&'a str>)> {
    words.iter().enumerate().find_map(|(i, word)| {
        let w = word.trim_start_matches('@').to_lowercase();
        if w.chars().count() < 3 {
            return None;
        }
        let who: Vec<String> = people
            .iter()
            // A team does not write PRs.
            .filter(|p| !p.login.contains('/'))
            .filter(|p| p.login.to_lowercase().contains(&w) || p.name.to_lowercase().contains(&w))
            .map(|p| p.login.clone())
            .collect();
        // A word that fits many people is more likely just a word.
        (1..=4).contains(&who.len()).then(|| {
            let mut rest = words.to_vec();
            rest.remove(i);
            (who, rest)
        })
    })
}

/// The searches to run, the most telling first.
fn searches(text: &str, scope: &str, people: &[Person]) -> Vec<String> {
    let clean = text.replace('#', " ");
    let words: Vec<&str> = clean.split_whitespace().collect();
    let all = words.join(" ");
    let within = format!("is:pr {scope} sort:updated-desc");
    // One search for each person, because GitHub can read two `author:` side by side as both at once.
    let by = |who: &[String], rest: &str| -> Vec<String> {
        let each = who.iter().map(|w| format!("{within} author:{w} {rest}"));
        each.map(|q| q.trim_end().to_string()).collect()
    };
    if let Some((who, rest)) = from(&words, people) {
        let mut out = by(&who, &rest.join(" "));
        out.truncate(AT_ONCE);
        return out;
    }
    let mut out = vec![format!("{within} in:title {all}")];
    if let Some((who, rest)) = whose(&words, people) {
        let rest = rest.join(" ");
        // The next search finds these too, but not first.
        if let ([one], false) = (&who[..], rest.is_empty()) {
            out.push(format!("{within} author:{one} in:title {rest}"));
        }
        out.extend(by(&who, &rest));
    }
    out.truncate(AT_ONCE);
    out.push(format!("{within} {all}"));
    out
}

/// One list without repeats, with the PR whose number was typed on top.
fn merge(pages: &[&Value], text: &str, config: &Config) -> Vec<Found> {
    let mut seen = HashSet::new();
    let mut all: Vec<Found> = pages
        .iter()
        .flat_map(|p| p["nodes"].as_array().into_iter().flatten())
        .filter_map(|p| {
            let found = Found {
                owner: s(&p["repository"]["owner"]["login"]).into(),
                repo: s(&p["repository"]["name"]).into(),
                number: p["number"].as_u64()?,
                title: s(&p["title"]).into(),
                author: p["author"]["login"].as_str().unwrap_or("ghost").into(),
                state: match s(&p["state"]) {
                    "OPEN" if p["isDraft"] == true => "draft".into(),
                    state => state.to_lowercase(),
                },
            };
            // Words such as `repo:` typed in the search could reach outside.
            let ours = config.has(&found.owner, &found.repo);
            (ours && seen.insert((found.owner.to_lowercase(), found.repo.clone(), found.number)))
                .then_some(found)
        })
        .collect();
    let numbers: Vec<u64> = text
        .split(|c: char| !c.is_ascii_digit())
        .filter_map(|n| n.parse().ok())
        .collect();
    all.sort_by_key(|f| !numbers.contains(&f.number));
    all.truncate(MOST);
    all
}

pub fn find(store: &Store, config: &Config, text: &str) -> Result<Vec<Found>, String> {
    if text.trim().chars().count() < 2 {
        return Ok(Vec::new());
    }
    let people = people(store, &config.owners_by_name());
    let scopes = config.scopes();
    let found: Vec<Result<Vec<Value>, String>> = thread::scope(|t| {
        let each: Vec<_> = (scopes.iter())
            .map(|scope| t.spawn(|| ask(&searches(text, scope, &people))))
            .collect();
        each.into_iter().map(|e| e.join().unwrap()).collect()
    });
    let pages = parts::side_by_side(found.into_iter().collect::<Result<_, _>>()?);
    Ok(merge(&pages.iter().collect::<Vec<_>>(), text, config))
}

/// All searches of one scope at once, a page for each.
fn ask(asked: &[String]) -> Result<Vec<Value>, String> {
    let names = &["a", "b", "c", "d", "e", "f"][..asked.len()];
    let head: Vec<String> = names.iter().map(|n| format!("${n}:String!")).collect();
    let body: String = names
        .iter()
        .map(|n| format!("{n}:search(query:${n},type:ISSUE,first:15){{{FIELDS}}} "))
        .collect();
    let query = format!("query({}){{{body}}}", head.join(","));
    let vars: Vec<(&str, &str)> = names
        .iter()
        .copied()
        .zip(asked.iter().map(String::as_str))
        .collect();
    let mut got = github::graphql(&query, &vars)?;
    Ok(names.iter().map(|n| got["data"][*n].take()).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn people() -> Vec<Person> {
        [
            ("LeeWong", "Lee Wong"),
            ("kim42", "Kim Tan"),
            ("sam-t", "Sam Tan"),
        ]
        .map(|(login, name)| Person {
            login: login.into(),
            name: name.into(),
        })
        .into()
    }

    #[test]
    fn a_name_finds_that_persons_prs() {
        let q = searches("wong #modal", "user:acme", &people());
        assert_eq!(
            q,
            [
                "is:pr user:acme sort:updated-desc in:title wong modal",
                "is:pr user:acme sort:updated-desc author:LeeWong in:title modal",
                "is:pr user:acme sort:updated-desc author:LeeWong modal",
                "is:pr user:acme sort:updated-desc wong modal"
            ]
        );
        let q = searches("@tan", "user:acme", &people());
        assert_eq!(
            q[1..3],
            [
                "is:pr user:acme sort:updated-desc author:kim42",
                "is:pr user:acme sort:updated-desc author:sam-t"
            ]
        );
        assert_eq!(searches("fix it", "user:acme", &people()).len(), 2);
    }

    #[test]
    fn from_asks_for_each_person_on_their_own() {
        let ask = |text: &str| searches(text, "user:acme", &people());
        let by = |rest: &str| format!("is:pr user:acme sort:updated-desc author:{rest}");
        assert_eq!(ask("from:@LEEWONG modal"), [by("LeeWong modal")]);
        assert_eq!(
            ask("From:kim fix from:sam-t"),
            [by("kim42 fix"), by("sam-t fix")]
        );
        assert_eq!(ask("from:guest"), [by("guest")]);
        // Not a name, so it cannot slip a filter of its own into the search.
        assert_eq!(ask("from:a:b").len(), 2);
        let crowd: Vec<Person> = (0..9)
            .map(|i| Person {
                login: format!("dev{i}"),
                name: String::new(),
            })
            .collect();
        assert_eq!(searches("from:dev", "user:acme", &crowd).len(), AT_ONCE);
    }

    #[test]
    fn a_word_that_fits_many_people_is_a_word() {
        let many: Vec<Person> = (0..9)
            .map(|i| Person {
                login: format!("dev{i}"),
                name: String::new(),
            })
            .collect();
        assert_eq!(whose(&["dev"], &many), None);
        assert!(whose(&["dev7"], &many).is_some());
    }

    #[test]
    fn the_typed_number_leads_and_nothing_repeats_or_leaves_the_organisation() {
        let pr = |owner: &str, n: u64| json!({ "number": n, "title": "t", "state": "OPEN", "isDraft": n == 2, "author": null, "repository": { "name": "web", "owner": { "login": owner } } });
        let (a, b) = (
            json!({ "nodes": [pr("acme", 1), pr("acme", 2)] }),
            json!({ "nodes": [pr("acme", 2), pr("other", 3), pr("Acme", 42)] }),
        );
        let acme = Config {
            owners: vec!["acme".into()],
            ..Config::default()
        };
        let all = merge(&[&a, &b], "web #42", &acme);
        let said: Vec<_> = all.iter().map(|f| (f.number, &*f.state)).collect();
        assert_eq!(said, [(42, "open"), (1, "open"), (2, "draft")]);
    }

    /// `SIFT_OWNER=<name> SIFT_FIND='a,b c' cargo test find_real_prs -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn find_real_prs() {
        let store = Store::memory();
        let config = Config {
            owners: vec![std::env::var("SIFT_OWNER").unwrap()],
            ..Config::default()
        };
        for text in std::env::var("SIFT_FIND").unwrap().split(',') {
            let started = std::time::Instant::now();
            let all = find(&store, &config, text).unwrap();
            println!(
                "== {text}: {} in {:.1}s",
                all.len(),
                started.elapsed().as_secs_f32()
            );
            for f in all.iter().take(5) {
                println!(
                    "  {}#{} {} {} | {}",
                    f.repo, f.number, f.state, f.author, f.title
                );
            }
        }
    }
}
