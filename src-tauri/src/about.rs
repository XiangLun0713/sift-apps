//! What Rust itself knows about a PR: its branch, its newest commit and its author. No page has to say it.

use crate::{github, handoff::git, pr::PrRef, store::Store};
use serde_json::Value;
use std::path::Path;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct About {
    pub branch: String,
    /// The newest one, or nothing when GitHub did not say.
    pub commit: String,
    /// Whether the branch is known to be in this repository. One of a fork can be called `main`, which is not your
    /// `main`.
    pub here: bool,
    /// Who wrote it, when that is not you.
    pub author: Option<String>,
    /// False when GitHub did not say who wrote it. That is not the same as you.
    pub known: bool,
}

impl About {
    /// Whether the branch of that name in this folder is the one of the PR.
    pub fn is_in(&self, folder: &Path) -> bool {
        self.here || self.reaches(folder)
    }
    /// Whether what this folder stands on has the newest commit of the PR.
    pub fn reaches(&self, folder: &Path) -> bool {
        let has = ["merge-base", "--is-ancestor", &self.commit, "HEAD"];
        !self.commit.is_empty() && git(folder, &has).is_ok()
    }
}

fn about_in(queue: &Value, raw: &Value) -> About {
    let said = |v: &Value| v.as_str().unwrap_or_default().to_string();
    let author = said(&raw["author"]["login"]);
    About {
        known: !author.is_empty(),
        here: raw["isCrossRepository"] == false,
        commit: said(&raw["headRefOid"]),
        branch: said(&raw["headRefName"]),
        author: (!author.is_empty() && queue["me"].as_str() != Some(&author)).then_some(author),
    }
}

/// From the list that is stored. A PR that is not in it, such as one from a link, is asked for.
pub fn about(store: &Store, pr: &PrRef) -> About {
    let queue: Value = (store.get("queue"))
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    let listed = (["asked", "mine", "agents"].iter())
        .filter_map(|list| queue[list].as_array())
        .flatten()
        .find(|raw| PrRef::of(raw) == *pr);
    match listed {
        Some(raw) => about_in(&queue, raw),
        None => about_in(&queue, &github::one(pr).unwrap_or_default()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn names_the_author_unless_it_is_you() {
        let raw = |number: u64, login: &str| {
            json!({
                "repository": { "name": "web", "owner": { "login": "acme" } },
                "number": number, "headRefName": "feat/a", "author": { "login": login },
            })
        };
        let queue = json!({ "me": "robin", "asked": [raw(1, "kim")], "mine": [raw(2, "robin")] });
        let store = Store::memory();
        store.put("queue", &queue.to_string()).unwrap();
        let said = |number: u64| {
            let pr = PrRef {
                owner: "acme".into(),
                repo: "web".into(),
                number,
            };
            about(&store, &pr)
        };
        assert_eq!(said(1).author.as_deref(), Some("kim"));
        assert_eq!((said(2).author, &*said(2).branch), (None, "feat/a"));
        assert!(said(1).known && said(2).known);
        // GitHub gives no author for an account that is gone, and nothing when it cannot be reached.
        assert!(!about_in(&queue, &json!({ "author": null })).known && !About::default().known);
    }

    #[test]
    fn a_branch_is_in_this_repository_only_when_github_says_so() {
        let here = |raw: Value| about_in(&Value::Null, &raw).here;
        assert!(here(json!({ "isCrossRepository": false })));
        assert!(!here(json!({ "isCrossRepository": true })));
        assert!(!here(json!({})) && !here(Value::Null) && !About::default().here);
    }
}
