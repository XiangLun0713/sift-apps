//! What changed on the PRs in your queue from one check to the next, so that an AI can ask for it. It is worked out from
//! what the check brought anyway. Only what became of a PR that left the queue is asked, and only while an AI is let in.

use crate::{
    claude,
    config::Config,
    github,
    store::{Change, Store},
};
use serde_json::{Value, json};
use std::collections::{BTreeMap, HashSet};

/// How long a PR that left your queue is followed until it is merged or closed, in seconds.
const FOLLOWED: i64 = 14 * 86400;
/// GitHub takes no more in one question.
const AT_ONCE: usize = 100;

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

/// The PRs that an AI may ask about, by name, each with whether it is your own.
fn listed(queue: &Value) -> BTreeMap<String, (&Value, bool)> {
    let list = |which: &str, own: bool| {
        let prs = queue[which].as_array().into_iter().flatten();
        prs.map(move |pr| (claude::name(pr), (pr, own)))
    };
    list("asked", false).chain(list("mine", true)).collect()
}

fn checks(pr: &Value) -> &Value {
    &pr["commits"]["nodes"][0]["commit"]["statusCheckRollup"]["state"]
}

/// What is different on a PR that was in the queue at both checks.
fn between(was: &Value, now: &Value) -> Vec<Value> {
    let mut out = Vec::new();
    if was["headRefOid"] != now["headRefOid"] {
        out.push(json!({ "kind": "pushed", "commit": now["headRefOid"] }));
    }
    if was["isDraft"] != now["isDraft"] {
        let kind = if now["isDraft"] == true {
            "draft"
        } else {
            "ready"
        };
        out.push(json!({ "kind": kind }));
    }
    // What an earlier Sift stored has no number, and then nothing can be said.
    if let (Some(old), Some(all)) = (
        was["totalCommentsCount"].as_u64(),
        now["totalCommentsCount"].as_u64(),
    ) && all > old
    {
        out.push(json!({ "kind": "comments", "new": all - old, "all": all }));
    }
    // A run that has not ended says nothing yet. Its result comes with a later check.
    let done = |state: &Value| !matches!(s(state), "" | "PENDING" | "EXPECTED");
    if checks(was) != checks(now) && done(checks(now)) {
        out.push(json!({ "kind": "checks", "was": checks(was), "now": checks(now) }));
    }
    if was["reviewDecision"] != now["reviewDecision"] {
        out.push(
            json!({ "kind": "review", "was": was["reviewDecision"], "now": now["reviewDecision"] }),
        );
    }
    out
}

fn has_left(c: &Change) -> bool {
    c.facts["changes"][0]["kind"] == "left"
}

/// The PRs that left the queue some time ago, and of which that is still the last that is known.
fn followed(store: &Store) -> Result<Vec<Change>, String> {
    let mut seen = HashSet::new();
    let mut all = store.changes(store.now()? - FOLLOWED)?;
    all.retain(|c| seen.insert(c.pr.clone()) && has_left(c));
    Ok(all)
}

/// What became of each, by GitHub's id. Without an answer they only left, and the next check asks again.
fn fates(
    ids: &[String],
    ask: impl Fn(&[String]) -> Result<Value, String>,
) -> (BTreeMap<String, String>, Result<(), String>) {
    let mut fates = BTreeMap::new();
    for some in ids.chunks(AT_ONCE) {
        match ask(some) {
            Ok(found) => {
                let found = found.as_array().into_iter().flatten();
                fates.extend(found.map(|pr| (s(&pr["id"]).into(), s(&pr["state"]).into())));
            }
            Err(e) => return (fates, Err(e)),
        }
    }
    (fates, Ok(()))
}

/// Asks GitHub whether these are open, merged or closed.
pub fn ask(ids: &[String]) -> Result<Value, String> {
    github::by_id(ids, "... on PullRequest{id state}")
}

/// Compares two checks and keeps what is different. The first check has nothing to compare with.
pub fn note(
    store: &Store,
    config: &Config,
    before: Option<&str>,
    now: &Value,
    ask: impl Fn(&[String]) -> Result<Value, String>,
) -> Result<(), String> {
    store.look_for_changes()?;
    let Some(before) = before.and_then(|q| serde_json::from_str::<Value>(q).ok()) else {
        return Ok(());
    };
    let (was, now) = (listed(&before), listed(now));
    let row = |name: &str, node: &str, title: &Value, own: bool, changes: Vec<Value>| {
        let facts = json!({ "title": title, "own": own, "changes": changes });
        (name.to_string(), node.to_string(), facts)
    };
    let mut rows = Vec::new();
    for (name, (pr, own)) in &now {
        let changes = match was.get(name) {
            Some((old, _)) => between(old, pr),
            None => vec![json!({ "kind": "new", "commit": pr["headRefOid"] })],
        };
        if !changes.is_empty() {
            rows.push(row(name, s(&pr["id"]), &pr["title"], *own, changes));
        }
    }
    let allowed = |name: &str| {
        let (owner, repo) = crate::pr::repository_in(name).unwrap_or_default();
        config.has(owner, repo)
    };
    // Each with whether it was told already that it left.
    let mut gone: Vec<(String, String, Value, bool, bool)> = (was.iter())
        .map(|(name, (pr, own))| {
            let (node, title) = (s(&pr["id"]).into(), pr["title"].clone());
            (name.clone(), node, title, *own, false)
        })
        .chain(followed(store)?.into_iter().map(|c| {
            let own = c.facts["own"] == true;
            (c.pr, c.node, c.facts["title"].clone(), own, true)
        }))
        .collect();
    // One that is no longer allowed has not changed, and GitHub is not asked about it.
    gone.retain(|(name, ..)| !now.contains_key(name) && allowed(name));
    let let_in = (store.doors()?.iter()).any(|d| d.owners.iter().any(|o| config.names_owner(o)));
    let ids: Vec<String> = (gone.iter().map(|g| g.1.clone()))
        .filter(|id| let_in && !id.is_empty())
        .collect();
    let (fates, asked) = fates(&ids, ask);
    for (name, node, title, own, told) in gone {
        let kind = match fates.get(&node).map(String::as_str) {
            Some("MERGED") => "merged",
            Some("CLOSED") => "closed",
            _ if told => continue,
            _ => "left",
        };
        rows.push(row(
            &name,
            &node,
            &title,
            own,
            vec![json!({ "kind": kind })],
        ));
    }
    if !rows.is_empty() {
        store.add_changes(&rows)?;
    }
    asked
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    fn pr(n: u64, over: Value) -> Value {
        let mut pr = json!({ "id": format!("P{n}"), "repository": { "name": "web", "owner": { "login": "acme" } },
            "number": n, "title": "Retry uploads", "headRefOid": "one", "isDraft": false, "totalCommentsCount": 2,
            "reviewDecision": "REVIEW_REQUIRED", "commits": ci("PENDING") });
        for (k, v) in over.as_object().unwrap() {
            pr[k] = v.clone();
        }
        pr
    }
    fn ci(state: &str) -> Value {
        json!({ "nodes": [{ "commit": { "statusCheckRollup": { "state": state } } }] })
    }
    fn queue(asked: &[Value], mine: &[Value]) -> Value {
        json!({ "asked": asked, "mine": mine })
    }
    fn acme() -> Config {
        Config {
            owners: vec!["acme".into()],
            ..Config::default()
        }
    }
    fn let_in(store: &Store) {
        store.save_door("Codex", &["acme".into()], false).unwrap();
    }
    fn no_question(_: &[String]) -> Result<Value, String> {
        panic!("GitHub was asked")
    }
    /// The kinds of change on each PR, newest first.
    fn kinds(store: &Store) -> Vec<String> {
        let of = |c: &Change| {
            let all = c.facts["changes"].as_array().unwrap().iter();
            let all: Vec<&str> = all.map(|x| s(&x["kind"])).collect();
            format!("{} {}", c.pr, all.join(" "))
        };
        store.changes(0).unwrap().iter().map(of).collect()
    }

    #[test]
    fn the_first_check_and_one_without_news_say_nothing() {
        let (store, now) = (Store::memory(), queue(&[pr(1, json!({}))], &[]));
        note(&store, &acme(), None, &now, no_question).unwrap();
        note(&store, &acme(), Some(&now.to_string()), &now, no_question).unwrap();
        assert!(kinds(&store).is_empty() && store.looks_since().is_some());
    }

    #[test]
    fn each_change_is_told_with_its_numbers() {
        let store = Store::memory();
        let was = queue(&[pr(1, json!({ "isDraft": true })), pr(2, json!({}))], &[]);
        let changed = json!({ "headRefOid": "two", "totalCommentsCount": 5, "commits": ci("FAILURE"),
            "reviewDecision": "CHANGES_REQUESTED" });
        let now = queue(
            &[pr(1, changed), pr(2, json!({}))],
            &[pr(3, json!({ "title": "Mine" }))],
        );
        note(&store, &acme(), Some(&was.to_string()), &now, no_question).unwrap();
        assert_eq!(
            kinds(&store),
            [
                "acme/web#1 pushed ready comments checks review",
                "acme/web#3 new"
            ]
        );
        let all = store.changes(0).unwrap();
        assert_eq!(
            all[0].facts["changes"][2],
            json!({ "kind": "comments", "new": 3, "all": 5 })
        );
        assert_eq!(
            all[0].facts["changes"][3],
            json!({ "kind": "checks", "was": "PENDING", "now": "FAILURE" })
        );
        assert_eq!(all[1].facts["own"], true);
    }

    #[test]
    fn checks_that_run_and_a_count_nobody_knew_are_no_news() {
        let store = Store::memory();
        let old = json!({ "commits": ci("SUCCESS"), "totalCommentsCount": null });
        let was = queue(&[pr(1, old)], &[]).to_string();
        let now = queue(&[pr(1, json!({}))], &[]);
        note(&store, &acme(), Some(&was), &now, no_question).unwrap();
        assert!(kinds(&store).is_empty());
    }

    #[test]
    fn a_pr_that_left_is_followed_until_it_is_merged() {
        let store = Store::memory();
        let_in(&store);
        let asked = RefCell::new(Vec::new());
        let check = |was: &Value, now: &Value, state: Result<&str, String>| {
            note(&store, &acme(), Some(&was.to_string()), now, |ids| {
                asked.borrow_mut().push(ids.join(" "));
                let state = state.clone()?;
                let one = |id: &String| json!({ "id": id, "state": state });
                Ok(ids.iter().map(one).collect())
            })
        };
        let (both, one) = (
            queue(&[pr(1, json!({}))], &[pr(2, json!({}))]),
            queue(&[], &[pr(2, json!({}))]),
        );
        // Without an answer it is still told that it left.
        assert!(check(&both, &one, Err("offline".into())).is_err());
        check(&one, &one, Ok("OPEN")).unwrap();
        assert_eq!(kinds(&store), ["acme/web#1 left"]);
        check(&one, &one, Ok("MERGED")).unwrap();
        check(&one, &one, Ok("MERGED")).unwrap();
        assert_eq!(kinds(&store), ["acme/web#1 merged", "acme/web#1 left"]);
        check(&one, &queue(&[], &[]), Ok("CLOSED")).unwrap();
        assert_eq!(kinds(&store)[0], "acme/web#2 closed");
        assert_eq!(asked.into_inner(), ["P1", "P1", "P1", "P2"]);
    }

    #[test]
    fn github_is_asked_only_for_an_ai_and_never_about_what_you_did_not_allow() {
        let store = Store::memory();
        let (was, now) = (queue(&[pr(1, json!({}))], &[]), queue(&[], &[]));
        note(&store, &acme(), Some(&was.to_string()), &now, no_question).unwrap();
        assert_eq!(kinds(&store), ["acme/web#1 left"]);
        let_in(&store);
        let other = Config {
            repos: Some(vec!["acme/app".into()]),
            ..acme()
        };
        let was = queue(&[pr(2, json!({}))], &[]).to_string();
        note(&store, &other, Some(&was), &now, no_question).unwrap();
        assert_eq!(kinds(&store), ["acme/web#1 left"]);
    }
}
