//! What a push changed. A merge from main moves lines and changes the code around them, but not the author's
//! own changes, so what Claude said still stands and the PR has no news for you.

use crate::{claude, github, read, same::same, store::Store};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

fn at(pr: &Value, oid: &str) -> Value {
    let mut then = pr.clone();
    then["headRefOid"] = oid.into();
    then
}

/// The commit you reviewed, when the author has pushed since. An approval stands until GitHub dismisses it.
pub fn reviewed(pr: &Value) -> Option<&str> {
    let last = &pr["viewerLatestReview"];
    let oid = last["commit"]["oid"].as_str()?;
    (matches!(last["state"].as_str()?, "COMMENTED" | "CHANGES_REQUESTED")
        && pr["headRefOid"] != oid)
        .then_some(oid)
}

/// Whether the author changed their own code after your review. When that cannot be told, the answer is yes.
pub fn changed(store: &Store, pr: &Value, now: &str) -> bool {
    let Some(oid) = reviewed(pr) else {
        return false;
    };
    let was = github::files_at(store, pr, oid);
    was.map_or(true, |was| {
        was != now && same(&was, now).is_none_or(|s| s.unsure)
    })
}

/// The newest commit of every PR in the stored queue, by its name.
pub fn heads(store: &Store) -> BTreeMap<String, String> {
    let queue = store
        .get("queue")
        .and_then(|q| serde_json::from_str::<Value>(&q).ok());
    let lists = queue
        .as_ref()
        .and_then(Value::as_object)
        .into_iter()
        .flatten();
    lists
        .filter_map(|(_, list)| list.as_array())
        .flatten()
        .filter_map(|pr| Some((claude::name(pr), pr["headRefOid"].as_str()?.to_string())))
        .collect()
}

/// Keeps what Claude said of a PR when nothing but merges came in since. Two patches alone cannot prove that,
/// because a line moved between two alike places looks the same, so the commits must say it too.
pub fn keep_answers(store: &Store, pr: &Value, now: &str, before: Option<&String>) {
    keep(store, pr, now, before, |was| {
        read::only_merged_since(pr, was)
    });
}

fn keep(
    store: &Store,
    pr: &Value,
    now: &str,
    before: Option<&String>,
    merged: impl Fn(&str) -> Result<bool, String>,
) {
    let head = pr["headRefOid"].as_str().unwrap_or_default();
    // Looked at once for each push. Without an answer Claude is asked, as for any new code.
    if before.is_some_and(|b| b == head) || store.get(&claude::key(pr, now)).is_some() {
        return;
    }
    let known: BTreeSet<&str> = before
        .map(String::as_str)
        .into_iter()
        .chain(reviewed(pr))
        .collect();
    for oid in known {
        let Some(was) = github::known_files(store, &at(pr, oid)) else {
            continue;
        };
        if store.get(&claude::key(pr, &was)).is_none() {
            continue;
        }
        if let Some(same) = same(&was, now)
            && merged(oid) == Ok(true)
        {
            claude::carry(store, pr, &was, now, &same);
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::questions;
    use serde_json::json;

    const WAS: &str = "@@ -10,6 +10,7 @@ fn a\n one\n two\n three\n+mine\n four\n five\n six";

    fn files(patch: &str) -> String {
        json!([{ "path": "a.ts", "status": "modified", "add": 1, "del": 0, "patch": patch }])
            .to_string()
    }

    fn pr(head: &str, state: &str) -> Value {
        json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": 7, "headRefOid": head,
            "baseRefName": "main", "viewerLatestReview": { "state": state, "commit": { "oid": "a".repeat(40) } } })
    }

    #[test]
    fn a_pr_comes_back_for_a_change_and_not_for_a_merge() {
        let store = Store::memory();
        let old = "a".repeat(40);
        store
            .put(&format!("files:acme/web#7@{old}"), &files(WAS))
            .unwrap();
        let pushed = |state: &str, now: &str| changed(&store, &pr("b", state), &files(now));
        let merged = WAS.replace("@@ -10,6 +10,7 @@", "@@ -50,6 +50,7 @@");
        for state in ["COMMENTED", "CHANGES_REQUESTED"] {
            assert!(pushed(state, &WAS.replace("+mine", "+yours")));
            assert!(!pushed(state, &merged));
        }
        assert!(!pushed("APPROVED", &WAS.replace("+mine", "+yours")));
        assert!(!changed(&store, &pr(&old, "COMMENTED"), "[]"));
        let picture =
            json!([{ "path": "a.png", "status": "modified", "add": 0, "del": 0, "patch": null }]);
        assert!(
            same(&picture.to_string(), &picture.to_string())
                .unwrap()
                .unsure
        );
    }

    #[test]
    fn an_answer_is_kept_only_when_nothing_but_merges_came_in() {
        let old = "a".repeat(40);
        let now = files(&WAS.replace("@@ -10,6 +10,7 @@", "@@ -50,6 +50,7 @@"));
        let kept = |now: &str, before: Option<&String>, merged: Result<bool, String>| {
            let store = Store::memory();
            let was = files(WAS);
            store.put(&format!("files:acme/web#7@{old}"), &was).unwrap();
            let read = json!({ "said": { "read": [{ "path": "a.ts", "line": 13, "lines": 1, "why": "w" }] } });
            store
                .put(&claude::key(&pr("b", ""), &was), &read.to_string())
                .unwrap();
            let bugs = json!({ "said": { "bugs": [{ "path": "a.ts", "line": 13, "what": "b" }], "hold": "" } });
            let check = |files: &str| claude::check_key(&pr("b", ""), &claude::hash(&[files]));
            store.put(&check(&was), &bugs.to_string()).unwrap();
            let asked =
                json!({ "questions": [{ "path": "a.ts", "line": 13, "lines": 1 }], "lost": 0 });
            let questions = |files: &str| questions::key(&pr("b", ""), files);
            store.put(&questions(&was), &asked.to_string()).unwrap();
            keep(&store, &pr("b", "COMMENTED"), now, before, |oid| {
                assert_eq!(oid, old);
                merged.clone()
            });
            let line = |key: &str, list: &str| {
                let said: Value = serde_json::from_str(&store.get(key)?).unwrap();
                said.pointer(list)?[0]["line"].as_u64()
            };
            (
                line(&claude::key(&pr("b", ""), now), "/said/read"),
                line(&check(now), "/said/bugs"),
                line(&questions(now), "/questions"),
            )
        };
        assert_eq!(
            kept(&now, Some(&old), Ok(true)),
            (Some(53), Some(53), Some(53))
        );
        // A PR that left the queue after your review is known by the commit you reviewed.
        assert_eq!(kept(&now, None, Ok(true)), (Some(53), Some(53), Some(53)));
        assert_eq!(kept(&now, Some(&old), Ok(false)), (None, None, None));
        assert_eq!(
            kept(&now, Some(&old), Err("offline".into())),
            (None, None, None)
        );
        let edited = now.replace("+mine", "+yours");
        assert_eq!(kept(&edited, Some(&old), Ok(true)), (None, None, None));
    }

    #[test]
    fn the_stored_queue_says_which_commit_was_the_newest() {
        let store = Store::memory();
        assert!(heads(&store).is_empty());
        let queue = json!({ "me": "robin", "asked": [pr("b", "")], "mine": [], "failed": [] });
        store.put("queue", &queue.to_string()).unwrap();
        assert_eq!(heads(&store)["acme/web#7"], "b");
    }
}
