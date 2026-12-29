//! Tries every change on the real GitHub, in a repository made for that. Needs two open draft PRs of yours,
//! the older with a changed line in `src/a.ts`, and a workflow with one job that fails.
//!
//! `SIFT_PLAYGROUND=<you>/sift-playground cargo test live -- --ignored --nocapture`

use crate::{checks, edit, github, own, pr::PrRef, read, threads, write};
use serde_json::{Value, json};
use std::{fmt::Debug, thread::sleep, time::Duration};

fn step<T: Debug>(all: &mut Vec<String>, name: &str, done: Result<T, String>) -> Option<T> {
    println!(
        "{} {name}: {done:?}",
        if done.is_ok() { "ok  " } else { "FAIL" }
    );
    if done.is_err() {
        all.push(name.into());
    }
    done.ok()
}

fn is(all: &mut Vec<String>, name: &str, fine: bool) {
    step(all, name, fine.then_some(()).ok_or_else(|| "not so".into()));
}

fn from<T: serde::de::DeserializeOwned>(v: Value) -> T {
    serde_json::from_value(v).unwrap()
}

fn head(pr: &PrRef) -> String {
    github::one(pr).unwrap()["headRefOid"]
        .as_str()
        .unwrap()
        .into()
}

/// GitHub needs a moment before a change shows.
fn soon(pr: &PrRef, fine: impl Fn(&Value) -> bool) -> bool {
    (0..15).any(|_| {
        sleep(Duration::from_secs(2));
        github::one(pr).is_ok_and(|p| fine(&p))
    })
}

const PIXEL: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

#[test]
#[ignore = "changes a playground repository on GitHub"]
fn live() {
    let place = std::env::var("SIFT_PLAYGROUND").unwrap();
    let (owner, repo) = place.split_once('/').unwrap();
    assert_eq!(repo, "sift-playground", "never run this anywhere else");
    let of = |number| PrRef {
        owner: owner.into(),
        repo: repo.into(),
        number,
    };
    let found = github::search(
        &format!("is:pr is:open author:@me repo:{place} sort:created-asc"),
        "fragment F on PullRequest{number}",
    );
    let numbers: Vec<u64> = (found.unwrap().1.iter())
        .filter_map(|p| p["number"].as_u64())
        .collect();
    let (pr, other) = (of(numbers[0]), of(numbers[1]));
    let bad = &mut Vec::new();

    let old = head(&pr);
    let review: write::Review = from(
        json!({ "event": "COMMENT", "body": "", "commit": old, "comments": [
        { "path": "src/a.ts", "line": 2, "side": "RIGHT", "body": "shorter?\n```suggestion\nexport const b = 7;\n```" }
    ] }),
    );
    step(
        bad,
        "a review with only a line comment",
        write::review(&pr, &review),
    );
    let on_file: write::Review = from(
        json!({ "event": "COMMENT", "body": "", "commit": old, "comments": [],
        "files": [{ "path": "src/a.ts", "body": "Does this file belong here?" }] }),
    );
    step(
        bad,
        "a review with only a comment on a file",
        write::review(&pr, &on_file),
    );
    let stale: write::Review =
        from(json!({ "event": "COMMENT", "body": "x", "commit": "0".repeat(40), "comments": [] }));
    is(
        bad,
        "a review of other code is refused",
        write::review(&pr, &stale).is_err(),
    );

    sleep(Duration::from_secs(3));
    let talk = serde_json::to_value(threads::talk(&pr).unwrap()).unwrap();
    let extra = &talk["extras"][0];
    let (comment, thread) = (
        extra["id"].as_str().unwrap(),
        extra["thread"].as_str().unwrap(),
    );
    is(
        bad,
        "the suggestion is read",
        extra["change"]["text"]
            .as_str()
            .is_some_and(|t| t.contains("b = 7")),
    );
    step(bad, "react", threads::react(comment, "HEART", true));
    step(
        bad,
        "take the reaction back",
        threads::react(comment, "HEART", false),
    );
    step(bad, "reply", write::reply(thread, "a reply"));
    step(
        bad,
        "apply the suggestion",
        threads::apply(&pr, comment, &old, "export const b = 7;"),
    );
    is(
        bad,
        "it is a new commit",
        soon(&pr, |p| p["headRefOid"] != old.as_str()),
    );
    step(bad, "resolve", write::resolve(thread));

    let picture = || {
        vec![from::<github::Image>(
            json!({ "name": "image-1.png", "data": PIXEL }),
        )]
    };
    let text = "a comment ![a](./image-1.png)";
    let warned = step(
        bad,
        "comment with a picture",
        threads::say(&pr, text, &picture()),
    );
    is(bad, "the picture went up", warned.as_deref() == Some(""));

    let change: edit::Edit = from(
        json!({ "title": ["Playground one", "Playground 1"], "body": ["Made-up text for one.", "New text"], "add_labels": ["bug"] }),
    );
    step(
        bad,
        "edit title, text and labels",
        edit::save(&pr, &change, &[]),
    );
    is(
        bad,
        "an edit over someone else's is refused",
        edit::save(&pr, &change, &[]).is_err(),
    );

    if let Some(v) = step(
        bad,
        "viewed files",
        read::viewed(&pr).map(|v| serde_json::to_value(v).unwrap()),
    ) {
        let id = v["id"].as_str().unwrap();
        step(bad, "mark viewed", read::set_viewed(id, "src/a.ts", true));
        let now = serde_json::to_value(read::viewed(&pr).unwrap()).unwrap();
        is(bad, "it is marked", now["paths"] == json!(["src/a.ts"]));
    }

    let branch = "feat/one";
    let far = step(
        bad,
        "how far behind",
        own::behind(&pr, branch).map(|b| (b.commits, b.can)),
    );
    is(bad, "one commit behind", far == Some((1, true)));
    step(
        bad,
        "update the branch",
        own::update(&pr, branch, &head(&pr)),
    );
    is(
        bad,
        "it caught up",
        (0..10).any(|_| {
            sleep(Duration::from_secs(2));
            own::behind(&pr, branch).is_ok_and(|b| b.commits == 0)
        }),
    );

    let mut job = None;
    for _ in 0..40 {
        sleep(Duration::from_secs(5));
        let found = checks::look(&pr).unwrap().all;
        job = found
            .iter()
            .find(|c| c.state == checks::State::Failed)
            .and_then(|c| c.job);
        if job.is_some() && found.iter().all(|c| c.state != checks::State::Running) {
            break;
        }
    }
    let log = job
        .ok_or("no check failed".into())
        .and_then(|j| checks::log(&pr, j));
    is(
        bad,
        "the log of a failed check",
        log.is_ok_and(|l| l["text"].as_str().is_some_and(|t| t.contains("oh no"))),
    );
    step(bad, "run the failed ones again", checks::rerun(&pr));

    step(bad, "close", own::set_open(&other, false));
    is(
        bad,
        "it is closed",
        soon(&other, |p| p["state"] == "CLOSED"),
    );
    step(bad, "reopen", own::set_open(&other, true));
    is(bad, "it is open", soon(&other, |p| p["state"] == "OPEN"));

    step(bad, "mark ready", own::set_draft(&pr, false));
    step(bad, "back to draft", own::set_draft(&pr, true));
    step(bad, "mark ready again", own::set_draft(&pr, false));
    is(bad, "it is ready", soon(&pr, |p| p["isDraft"] == false));
    let commit = head(&pr);
    if let Some(way) = step(
        bad,
        "how it can merge",
        own::look(&pr).map(|p| {
            serde_json::to_value(p).unwrap()["way"]
                .as_str()
                .unwrap()
                .to_string()
        }),
    ) {
        is(
            bad,
            "a merge of other code is refused",
            own::merge(&pr, &way, "SQUASH", &"0".repeat(40), &[]).is_err(),
        );
        step(bad, "merge", own::merge(&pr, &way, "SQUASH", &commit, &[]));
        is(bad, "it is merged", soon(&pr, |p| p["state"] == "MERGED"));
    }
    assert!(bad.is_empty(), "failed: {bad:?}");
}
