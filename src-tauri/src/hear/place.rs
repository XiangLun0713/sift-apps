//! Which PRs news is about, and where one of them goes in the stored queue.

use super::{About, News, why};
use crate::{claude::name, pr::PrRef};
use serde_json::Value;

const LISTS: [&str; 3] = ["asked", "mine", "agents"];

fn list<'a>(queue: &'a Value, name: &str) -> impl Iterator<Item = &'a Value> {
    queue[name].as_array().into_iter().flatten()
}

fn is(raw: &Value, pr: &PrRef) -> bool {
    let known = PrRef::of(raw);
    known.number == pr.number
        && known.owner.eq_ignore_ascii_case(&pr.owner)
        && known.repo.eq_ignore_ascii_case(&pr.repo)
}

/// Each PR once, with the reason that says most. One that is not in your lists counts only when the news is for you.
pub fn wanted<'a>(queue: &Value, news: &'a [News]) -> Vec<(PrRef, &'a str)> {
    let mut all: Vec<(PrRef, &str)> = Vec::new();
    for n in news {
        let found: Vec<PrRef> = match &n.about {
            About::Pr(pr) => {
                let known = LISTS.iter().any(|l| list(queue, l).any(|raw| is(raw, pr)));
                (known || is_for_you(&n.reason))
                    .then(|| pr.clone())
                    .into_iter()
                    .collect()
            }
            // Only your own, because GitHub sends this to whoever pushed.
            About::Branch {
                owner,
                repo,
                branch,
            } => (list(queue, "mine"))
                .filter(|raw| raw["headRefName"] == **branch)
                .map(PrRef::of)
                .filter(|pr| {
                    pr.owner.eq_ignore_ascii_case(owner) && pr.repo.eq_ignore_ascii_case(repo)
                })
                .collect(),
        };
        for pr in found {
            match all.iter_mut().find(|(known, _)| *known == pr) {
                Some((_, reason)) if !is_for_you(reason) => *reason = &n.reason,
                Some(_) => {}
                None => all.push((pr, &n.reason)),
            }
        }
    }
    all
}

fn is_for_you(reason: &str) -> bool {
    ["review_requested", "mention", "team_mention", "author"].contains(&reason)
}

/// Puts a PR where the last check had it, or among those that wait for you. One that is no longer open goes. False when
/// it belongs in no list. The next check settles what one PR alone cannot tell.
pub fn put(queue: &mut Value, raw: &Value, reason: &str) -> bool {
    let (open, me) = (
        raw["state"] == "OPEN",
        queue["me"].as_str().unwrap_or_default().to_string(),
    );
    let mut found = false;
    for l in LISTS {
        let Some(prs) = queue[l].as_array_mut() else {
            continue;
        };
        prs.retain_mut(|pr| {
            if name(pr) != name(raw) {
                return true;
            }
            found = true;
            *pr = raw.clone();
            open
        });
    }
    if found || !open {
        return found;
    }
    let to = if raw["author"]["login"] == *me {
        "mine"
    } else if reason == "review_requested" && why::asked(raw, &me).is_some() {
        "asked"
    } else {
        return false;
    };
    let Some(prs) = queue[to].as_array_mut() else {
        return false;
    };
    prs.push(raw.clone());
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn raw(number: u64, author: &str) -> Value {
        json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": number, "state": "OPEN",
            "title": "Old", "headRefName": format!("feat/{number}"), "author": { "login": author },
            "reviewRequests": { "nodes": [{ "requestedReviewer": { "__typename": "User", "login": "robin" } }] } })
    }
    fn queue() -> Value {
        json!({ "me": "robin", "asked": [raw(1, "kim"), raw(2, "kim")], "mine": [raw(3, "robin")], "agents": [], "failed": [] })
    }
    fn at(number: u64) -> PrRef {
        PrRef::of(&raw(number, "kim"))
    }
    fn pr(number: u64, reason: &str) -> News {
        News {
            reason: reason.into(),
            about: About::Pr(at(number)),
        }
    }
    fn branch(repo: &str, branch: &str) -> News {
        News {
            reason: "ci_activity".into(),
            about: About::Branch {
                owner: "acme".into(),
                repo: repo.into(),
                branch: branch.into(),
            },
        }
    }

    #[test]
    fn news_is_looked_at_for_your_lists_and_when_it_is_for_you() {
        let news = [
            pr(1, "subscribed"),
            pr(1, "mention"),
            pr(8, "subscribed"),
            pr(9, "review_requested"),
            branch("web", "feat/3"),
            // The branch of someone else, and one of the same name elsewhere.
            branch("web", "feat/2"),
            branch("app", "feat/3"),
        ];
        let want = [
            (at(1), "mention"),
            (at(9), "review_requested"),
            (at(3), "ci_activity"),
        ];
        assert_eq!(wanted(&queue(), &news), want);
    }

    #[test]
    fn one_pr_changes_and_the_others_stay_as_they_are() {
        let mut q = queue();
        let mut new = raw(2, "kim");
        new["title"] = "New".into();
        assert!(put(&mut q, &new, "comment"));
        let mut want = queue();
        want["asked"][1] = new;
        assert_eq!(q, want);
    }

    #[test]
    fn a_new_one_joins_the_list_it_belongs_to_and_a_closed_one_leaves() {
        let mut q = queue();
        assert!(put(&mut q, &raw(7, "kim"), "review_requested"));
        assert!(put(&mut q, &raw(8, "robin"), "author"));
        assert!(!put(&mut q, &raw(9, "kim"), "mention"));
        let mut merged = raw(3, "robin");
        merged["state"] = "MERGED".into();
        assert!(put(&mut q, &merged, "author"));
        merged["number"] = 10.into();
        assert!(!put(&mut q, &merged, "review_requested"));
        let numbers = |l: &str| list(&q, l).map(|p| p["number"].as_u64().unwrap()).collect();
        let (asked, mine): (Vec<u64>, Vec<u64>) = (numbers("asked"), numbers("mine"));
        assert_eq!((asked, mine), (vec![1, 2, 7], vec![8]));
    }
}
