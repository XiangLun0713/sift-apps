//! Everything Sift changes on GitHub. Each call is one click that already had its time to undo.

use crate::{github, pr::PrRef};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Deserialize)]
pub struct LineComment {
    path: String,
    line: u64,
    side: String,
    body: String,
}

#[derive(Deserialize)]
pub struct Review {
    event: String,
    body: String,
    comments: Vec<LineComment>,
    /// The commit that was on screen, so a push in between cannot be approved unseen.
    commit: String,
}

fn payload(r: &Review) -> Result<Value, String> {
    if !["APPROVE", "COMMENT", "REQUEST_CHANGES"].contains(&r.event.as_str()) {
        return Err(format!("Unknown review: {}", r.event));
    }
    if r.event != "APPROVE" && r.body.trim().is_empty() && r.comments.is_empty() {
        return Err("Write a comment first".into());
    }
    if r.comments
        .iter()
        .any(|c| c.body.trim().is_empty() || !["LEFT", "RIGHT"].contains(&c.side.as_str()))
    {
        return Err("A comment is empty or has no side".into());
    }
    let comments: Vec<Value> = r
        .comments
        .iter()
        .map(|c| json!({ "path": c.path, "line": c.line, "side": c.side, "body": c.body }))
        .collect();
    Ok(json!({ "commit_id": r.commit, "event": r.event, "body": r.body, "comments": comments }))
}

pub fn review(pr: &PrRef, review: &Review) -> Result<(), String> {
    let body = payload(review)?;
    let now = github::one(pr)?;
    if now["headRefOid"].as_str() != Some(review.commit.as_str()) {
        return Err("The author pushed new code, so nothing was posted. Look at the changes and post again.".into());
    }
    let url = format!("repos/{}/{}/pulls/{}/reviews", pr.owner, pr.repo, pr.number);
    github::send(
        &["api", &url, "--method", "POST", "--input", "-", "--silent"],
        &body,
    )
}

pub fn mutate(query: &str, vars: Value) -> Result<(), String> {
    github::send(
        &["api", "graphql", "--input", "-", "--silent"],
        &json!({ "query": query, "variables": vars }),
    )
}

pub fn reply(thread: &str, body: &str) -> Result<(), String> {
    if body.trim().is_empty() {
        return Err("Write a reply first".into());
    }
    mutate(
        "mutation($t:ID!,$b:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$t,body:$b}){clientMutationId}}",
        json!({ "t": thread, "b": body }),
    )
}

pub fn resolve(thread: &str) -> Result<(), String> {
    mutate(
        "mutation($t:ID!){resolveReviewThread(input:{threadId:$t}){clientMutationId}}",
        json!({ "t": thread }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make(event: &str, body: &str, comments: Vec<LineComment>) -> Review {
        Review {
            event: event.into(),
            body: body.into(),
            comments,
            commit: "abc".into(),
        }
    }

    #[test]
    fn sends_every_comment_in_one_review_for_the_commit_on_screen() {
        let c = LineComment {
            path: "a.ts".into(),
            line: 7,
            side: "RIGHT".into(),
            body: "[Q] ok?".into(),
        };
        let sent = payload(&make("COMMENT", "", vec![c])).unwrap();
        assert_eq!(
            sent,
            json!({ "commit_id": "abc", "event": "COMMENT", "body": "", "comments": [{ "path": "a.ts", "line": 7, "side": "RIGHT", "body": "[Q] ok?" }] })
        );
    }

    #[test]
    fn refuses_what_would_post_by_accident() {
        assert!(
            payload(&make("", "text", vec![])).is_err(),
            "no event would leave a hidden pending review"
        );
        assert!(payload(&make("COMMENT", " ", vec![])).is_err());
        assert!(payload(&make("REQUEST_CHANGES", "", vec![])).is_err());
        assert!(payload(&make("APPROVE", "", vec![])).is_ok());
        let empty = LineComment {
            path: "a".into(),
            line: 1,
            side: "RIGHT".into(),
            body: " ".into(),
        };
        assert!(payload(&make("APPROVE", "", vec![empty])).is_err());
    }
}
