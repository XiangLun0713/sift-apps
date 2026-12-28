//! How many reviews you asked others for, and how many you gave.

use crate::{config::Config, repos};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;

const ASKED: &str = "fragment F on PullRequest{timelineItems(last:50,itemTypes:[REVIEW_REQUESTED_EVENT]){nodes{... on ReviewRequestedEvent{createdAt requestedReviewer{... on User{login} ... on Team{slug}}}}}}";
const GAVE: &str = "fragment F on PullRequest{viewerLatestReview{submittedAt}}";
/// GitHub lists no more than this for one search.
const LISTED: usize = 1_000;

#[derive(Debug, PartialEq, Serialize)]
pub struct Given {
    asked: usize,
    given: usize,
    /// GitHub had more reviews than it lists at once, so `given` can be too low.
    more: bool,
}

fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

/// The day becomes part of a search, so only the plain shape is taken.
fn is_day(day: &str) -> bool {
    day.len() == 10
        && (day.bytes().enumerate()).all(|(i, b)| match i {
            4 | 7 => b == b'-',
            _ => b.is_ascii_digit(),
        })
}

/// One for each person or team on each PR, however often they were asked.
fn asked(prs: &[Value], since: &str) -> usize {
    (prs.iter())
        .map(|pr| {
            nodes(&pr["timelineItems"])
                .filter(|e| e["createdAt"].as_str().is_some_and(|at| at >= since))
                .map(|e| &e["requestedReviewer"])
                .filter_map(|r| r["login"].as_str().or(r["slug"].as_str()))
                .collect::<HashSet<_>>()
                .len()
        })
        .sum()
}

/// One for each PR of someone else, however often you reviewed it.
fn gave(prs: &[Value], since: &str) -> usize {
    (prs.iter())
        .filter_map(|pr| pr["viewerLatestReview"]["submittedAt"].as_str())
        .filter(|at| *at >= since)
        .count()
}

pub fn look(config: &Config, since: &str) -> Result<Given, String> {
    if !is_day(since) {
        return Err("This is not a day".into());
    }
    if config.scopes().is_empty() {
        return Err("Choose a repository in Settings first".into());
    }
    let mine = format!("is:pr author:@me updated:>={since}");
    let (_, prs) = repos::search(config, &mine, ASKED)?;
    let theirs = format!("is:pr reviewed-by:@me -author:@me updated:>={since}");
    let (_, reviewed) = repos::search(config, &theirs, GAVE)?;
    Ok(Given {
        asked: asked(&prs, since),
        given: gave(&reviewed, since),
        more: reviewed.len() >= LISTED,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn only_a_plain_day_reaches_the_search() {
        assert!(is_day("2026-01-31"));
        for day in [
            "",
            "2026-1-31",
            "2026-01-31 is:open",
            "2026-01-3x",
            "2026/01/31",
        ] {
            assert!(!is_day(day), "{day}");
        }
    }

    #[test]
    fn each_person_counts_once_for_each_pr_and_only_since_that_day() {
        let ask =
            |who: &str, at: &str| json!({ "createdAt": at, "requestedReviewer": { "login": who } });
        let pr = |all: Vec<Value>| json!({ "timelineItems": { "nodes": all } });
        let (old, new) = ("2026-01-01T08:00:00Z", "2026-01-20T08:00:00Z");
        let team = json!({ "createdAt": new, "requestedReviewer": { "slug": "web" } });
        let prs = [
            pr(vec![
                ask("kim", old),
                ask("kim", new),
                ask("kim", new),
                team,
            ]),
            pr(vec![ask("kim", new), ask("lee", old)]),
        ];
        assert_eq!(asked(&prs, "2026-01-10"), 3);
    }

    #[test]
    fn a_pr_you_reviewed_counts_once_and_only_since_that_day() {
        let pr = |at: Value| json!({ "viewerLatestReview": { "submittedAt": at } });
        let prs = [
            pr("2026-01-10T08:00:00Z".into()),
            pr("2026-01-09T23:59:59Z".into()),
            // Not sent yet.
            pr(Value::Null),
            json!({ "viewerLatestReview": null }),
        ];
        assert_eq!(gave(&prs, "2026-01-10"), 1);
    }
}
