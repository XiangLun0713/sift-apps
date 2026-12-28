//! What was said on the lines of a PR. GitHub counts these lists many times over, once for each thread of each PR, so
//! a check asks for them apart, and only where something can have changed. Everything else about a PR comes with every
//! check.

use crate::{github, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

pub const COMMENTS: &str =
    " comments(first:20){nodes{author{__typename login} bodyText createdAt}}";

const KEY: &str = "said";
/// Whoever edits a comment does not always change the time of the PR, so now and then everything is asked again.
const ALL_AGAIN: u64 = 3600;
/// GitHub takes no more in one question.
const AT_ONCE: usize = 100;

/// The threads of one PR, by their id, as they were when it last changed.
#[derive(Clone, Default, Serialize, Deserialize)]
struct Talk {
    changed: String,
    threads: BTreeMap<String, Value>,
}

/// Holds only the open PRs of the last check, so it never grows beyond them.
#[derive(Default, Serialize, Deserialize)]
struct Kept {
    /// When everything was last asked, in seconds.
    all: u64,
    prs: BTreeMap<String, Talk>,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn threads(pr: &Value) -> impl Iterator<Item = &Value> {
    pr["reviewThreads"]["nodes"]
        .as_array()
        .into_iter()
        .flatten()
}

impl Talk {
    fn fits(&self, pr: &Value) -> bool {
        self.changed == s(&pr["updatedAt"])
            && threads(pr).all(|t| self.threads.contains_key(s(&t["id"])))
    }
}

/// The question about a PR in a list: everything but what was said on its lines.
pub fn without() -> String {
    github::PR.replacen(COMMENTS, "", 1)
}

/// Asks what was said in these threads. Gives each by its id.
pub fn ask(ids: &[String]) -> Result<Value, String> {
    let query = format!(
        "query($ids:[ID!]!){{nodes(ids:$ids){{... on PullRequestReviewThread{{id{COMMENTS}}}}}}}"
    );
    Ok(github::graphql(&query, &github::ids(ids))?["data"]["nodes"].take())
}

/// Puts what was said back on its PRs, so that they look as if everything had been asked at once.
pub fn fill(
    store: &Store,
    prs: &mut [&mut Value],
    now: u64,
    ask: impl Fn(&[String]) -> Result<Value, String>,
) -> Result<(), String> {
    let kept = store.get(KEY).and_then(|k| serde_json::from_str(&k).ok());
    let mut old: Kept = kept.unwrap_or_default();
    // A clock that was set back must not put this off.
    if now.abs_diff(old.all) >= ALL_AGAIN {
        old = Kept {
            all: now,
            ..Kept::default()
        };
    }
    let mut new = Kept {
        all: old.all,
        ..Kept::default()
    };
    let mut wanted = Vec::new();
    for pr in prs.iter() {
        let url = s(&pr["url"]);
        if threads(pr).next().is_none() || new.prs.contains_key(url) {
            continue;
        }
        let known = old.prs.remove(url).filter(|t| t.fits(pr));
        if known.is_none() {
            wanted.extend(threads(pr).map(|t| s(&t["id"]).to_string()));
        }
        let changed = s(&pr["updatedAt"]).into();
        let talk = known.unwrap_or(Talk {
            changed,
            ..Talk::default()
        });
        new.prs.insert(url.into(), talk);
    }
    let mut found = BTreeMap::new();
    for some in wanted.chunks(AT_ONCE) {
        let Value::Array(answer) = ask(some)? else {
            return Err("GitHub did not say what was said on the lines".into());
        };
        for mut t in answer {
            found.insert(s(&t["id"]).to_string(), t["comments"].take());
        }
    }
    for pr in prs.iter_mut() {
        let Some(talk) = new.prs.get_mut(s(&pr["url"])) else {
            continue;
        };
        let Some(all) = pr["reviewThreads"]["nodes"].as_array_mut() else {
            continue;
        };
        // One that GitHub no longer has was deleted since the list was asked.
        all.retain_mut(|t| {
            let id = s(&t["id"]).to_string();
            if let Some(said) = found.get(&id) {
                talk.threads.insert(id.clone(), said.clone());
            }
            let said = talk.threads.get(&id);
            t["comments"] = said.cloned().unwrap_or_default();
            said.is_some()
        });
    }
    store.put(
        KEY,
        &serde_json::to_string(&new).map_err(|e| e.to_string())?,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::cell::RefCell;

    const HOUR: u64 = 3600;

    fn pr(n: u64, changed: &str, ids: &[&str]) -> Value {
        let threads: Vec<Value> = (ids.iter())
            .map(|id| json!({ "id": id, "isResolved": false }))
            .collect();
        json!({ "url": format!("u/{n}"), "updatedAt": changed, "reviewThreads": { "nodes": threads } })
    }

    fn comment(text: &str) -> Value {
        json!({ "nodes": [{ "bodyText": text }] })
    }

    /// One check. Gives the PRs as they are then, and which threads were asked about.
    fn check(
        store: &Store,
        now: u64,
        mut prs: Vec<Value>,
        text: &str,
    ) -> (Vec<Value>, Vec<String>) {
        let asked = RefCell::new(Vec::new());
        let mut all: Vec<&mut Value> = prs.iter_mut().collect();
        fill(store, &mut all, now, |ids| {
            asked.borrow_mut().extend_from_slice(ids);
            Ok(ids
                .iter()
                .map(|id| json!({ "id": id, "comments": comment(text) }))
                .collect())
        })
        .unwrap();
        (prs, asked.into_inner())
    }

    #[test]
    fn a_check_asks_for_everything_but_what_was_said_on_the_lines() {
        assert!(github::PR.contains(COMMENTS));
        let list = without();
        assert_eq!(list.len() + COMMENTS.len(), github::PR.len());
        assert!(!list.contains("bodyText"));
        // What changes without a new time on the PR, such as a check that finished or a base that moved.
        for needed in [
            "headRefOid",
            "updatedAt",
            "mergeable",
            "isInMergeQueue",
            "autoMergeRequest",
            "reviewDecision",
            "viewerLatestReview",
            "reviewRequests",
            "latestReviews",
            "statusCheckRollup{state}",
            "reviewThreads(first:60){nodes{id isResolved path line}}",
        ] {
            assert!(list.contains(needed), "{needed}");
        }
    }

    #[test]
    fn only_a_pr_that_changed_is_asked_about_again() {
        let store = Store::memory();
        let first = vec![
            pr(1, "a", &["T1", "T2"]),
            pr(2, "a", &["T3"]),
            pr(3, "a", &[]),
        ];
        let (now, asked) = check(&store, HOUR, first.clone(), "one");
        assert_eq!(asked, ["T1", "T2", "T3"]);
        assert_eq!(
            now[1]["reviewThreads"]["nodes"][0]["comments"],
            comment("one")
        );
        assert_eq!(now[2], first[2]);
        let (same, asked) = check(&store, HOUR + 60, first, "two");
        assert!(asked.is_empty());
        assert_eq!(same, now);
        // An answer in a thread changes the time of its PR, and a new thread is one nobody knows yet.
        let next = vec![pr(1, "a", &["T1", "T2", "T4"]), pr(2, "b", &["T3"])];
        let (now, asked) = check(&store, HOUR + 120, next, "two");
        assert_eq!(asked, ["T1", "T2", "T4", "T3"]);
        assert_eq!(
            now[1]["reviewThreads"]["nodes"][0]["comments"],
            comment("two")
        );
    }

    #[test]
    fn a_finished_check_a_review_a_conflict_and_a_new_commit_are_seen_without_a_new_time() {
        let store = Store::memory();
        check(&store, HOUR, vec![pr(1, "a", &["T1"])], "one");
        for (what, value) in [
            ("commits", json!("SUCCESS")),
            ("reviewDecision", json!("APPROVED")),
            ("mergeable", json!("CONFLICTING")),
            ("headRefOid", json!("new")),
        ] {
            let mut later = pr(1, "a", &["T1"]);
            later[what] = value.clone();
            later["reviewThreads"]["nodes"][0]["isResolved"] = true.into();
            let (now, asked) = check(&store, HOUR + 60, vec![later], "two");
            assert!(asked.is_empty());
            assert_eq!(now[0][what], value);
            let thread = &now[0]["reviewThreads"]["nodes"][0];
            assert_eq!(thread["isResolved"], true);
            assert_eq!(thread["comments"], comment("one"));
        }
    }

    #[test]
    fn everything_is_asked_again_after_an_hour_and_a_closed_pr_is_forgotten() {
        let store = Store::memory();
        let both = vec![pr(1, "a", &["T1"]), pr(2, "a", &["T2"])];
        check(&store, HOUR, both.clone(), "one");
        let (_, asked) = check(&store, 2 * HOUR - 1, both[..1].to_vec(), "two");
        assert!(asked.is_empty());
        assert!(!store.get(KEY).unwrap().contains("T2"));
        let (now, asked) = check(&store, 2 * HOUR, both[..1].to_vec(), "two");
        assert_eq!(asked, ["T1"]);
        assert_eq!(
            now[0]["reviewThreads"]["nodes"][0]["comments"],
            comment("two")
        );
    }

    #[test]
    fn a_pr_in_two_lists_is_asked_about_once_and_a_deleted_thread_goes() {
        let store = Store::memory();
        let mut prs = [pr(1, "a", &["T1", "T2"]), pr(1, "a", &["T1", "T2"])];
        let mut all: Vec<&mut Value> = prs.iter_mut().collect();
        fill(&store, &mut all, HOUR, |ids| {
            assert_eq!(ids, ["T1", "T2"]);
            Ok(json!([{ "id": "T1", "comments": comment("one") }, null]))
        })
        .unwrap();
        for p in &prs {
            let left = p["reviewThreads"]["nodes"].as_array().unwrap();
            assert_eq!(left.len(), 1);
            assert_eq!(left[0]["comments"], comment("one"));
        }
    }

    #[test]
    fn a_question_that_failed_is_asked_again_next_time() {
        let store = Store::memory();
        let mut one = pr(1, "a", &["T1"]);
        assert!(fill(&store, &mut [&mut one], HOUR, |_| Err("offline".into())).is_err());
        let (_, asked) = check(&store, HOUR + 60, vec![pr(1, "a", &["T1"])], "one");
        assert_eq!(asked, ["T1"]);
    }
}
