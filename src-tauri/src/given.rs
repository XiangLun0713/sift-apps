//! How many reviews you asked others for, and how many you gave.

use crate::{config::Config, github};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;

const ASKED: &str = "fragment F on PullRequest{timelineItems(last:50,itemTypes:[REVIEW_REQUESTED_EVENT]){nodes{... on ReviewRequestedEvent{createdAt requestedReviewer{... on User{login} ... on Team{slug}}}}}}";
const GAVE: &str = "query($from:DateTime!){viewer{login contributionsCollection(from:$from){pullRequestReviewContributionsByRepository(maxRepositories:100){repository{name owner{login}} contributions(first:100){pageInfo{hasNextPage} nodes{pullRequest{number author{login}}}}}}}}";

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

/// One for each PR of someone else, however often you reviewed it. Only your owners count.
fn gave(answer: &Value, config: &Config) -> (usize, bool) {
    let viewer = &answer["data"]["viewer"];
    let repos = &viewer["contributionsCollection"]["pullRequestReviewContributionsByRepository"];
    let (mut count, mut more) = (0, false);
    for repo in repos.as_array().into_iter().flatten() {
        let owner = repo["repository"]["owner"]["login"].as_str();
        if !config.has(owner.unwrap_or_default()) {
            continue;
        }
        let found = &repo["contributions"];
        more |= found["pageInfo"]["hasNextPage"] == true;
        count += nodes(found)
            .map(|c| &c["pullRequest"])
            .filter(|p| p["author"]["login"] != viewer["login"])
            .filter_map(|p| p["number"].as_u64())
            .collect::<HashSet<_>>()
            .len();
    }
    (count, more)
}

pub fn look(config: &Config, since: &str) -> Result<Given, String> {
    if !is_day(since) {
        return Err("This is not a day".into());
    }
    // Without owners the search would cover all of GitHub.
    if config.owners.is_empty() {
        return Err("Choose an organisation in Settings first".into());
    }
    let mine = format!("is:pr {} author:@me updated:>={since}", config.scope());
    let (_, prs) = github::search(&mine, ASKED)?;
    let answer = github::graphql(GAVE, &[("from", &format!("{since}T00:00:00Z"))])?;
    let (given, more) = gave(&answer, config);
    Ok(Given {
        asked: asked(&prs, since),
        given,
        more,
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
    fn a_review_counts_once_for_each_pr_of_someone_else_at_your_owners() {
        let review = |n: u64, who: &str| json!({ "pullRequest": { "number": n, "author": { "login": who } } });
        let repo = |owner: &str, more: bool, all: Vec<Value>| {
            json!({ "repository": { "name": "web", "owner": { "login": owner } },
                "contributions": { "pageInfo": { "hasNextPage": more }, "nodes": all } })
        };
        let answer = |repos: Vec<Value>| {
            json!({ "data": { "viewer": { "login": "robin", "contributionsCollection": {
                "pullRequestReviewContributionsByRepository": repos } } } })
        };
        let config = Config {
            owners: vec!["acme".into()],
            ..Config::default()
        };
        let acme = vec![
            review(1, "kim"),
            review(1, "kim"),
            review(2, "lee"),
            review(3, "robin"),
        ];
        let all = vec![
            repo("acme", false, acme.clone()),
            repo("other", true, vec![review(4, "kim")]),
        ];
        assert_eq!(gave(&answer(all), &config), (2, false));
        assert_eq!(
            gave(&answer(vec![repo("acme", true, acme)]), &config),
            (2, true)
        );
    }
}
