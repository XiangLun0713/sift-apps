//! Everything Sift changes on GitHub. Each call is one click that already had its time to undo.

use crate::{github, pr::PrRef};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Deserialize)]
pub struct LineComment {
    path: String,
    line: u64,
    side: String,
    /// The first line, when it is about more than one. `line` is then the last.
    #[serde(default)]
    start_line: Option<u64>,
    #[serde(default)]
    start_side: Option<String>,
    body: String,
}
impl LineComment {
    /// GitHub refuses the whole review when the lines of one comment stand the wrong way round.
    fn spans_well(&self) -> bool {
        match (self.start_line, &self.start_side) {
            (None, None) => true,
            (Some(start), Some(side)) => start > 0 && start < self.line && *side == self.side,
            _ => false,
        }
    }
    fn sent(&self) -> Value {
        let mut out =
            json!({ "path": self.path, "line": self.line, "side": self.side, "body": self.body });
        if let Some(start) = self.start_line {
            out["start_line"] = json!(start);
            out["start_side"] = json!(self.side);
        }
        out
    }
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
    if !r.comments.iter().all(LineComment::spans_well) {
        return Err("A comment on several lines does not say which".into());
    }
    let comments: Vec<Value> = r.comments.iter().map(LineComment::sent).collect();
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

    fn on(line: u64, body: &str) -> LineComment {
        LineComment {
            path: "a.ts".into(),
            line,
            side: "RIGHT".into(),
            start_line: None,
            start_side: None,
            body: body.into(),
        }
    }

    #[test]
    fn a_comment_on_several_lines_says_where_it_starts() {
        let from = |start: u64, side: &str| LineComment {
            start_line: Some(start),
            start_side: Some(side.into()),
            ..on(7, "Look")
        };
        let sent = payload(&make("COMMENT", "", vec![from(4, "RIGHT")])).unwrap();
        assert_eq!(
            sent["comments"][0],
            json!({ "path": "a.ts", "start_line": 4, "start_side": "RIGHT", "line": 7, "side": "RIGHT", "body": "Look" })
        );
        for bad in [
            from(7, "RIGHT"),
            from(9, "RIGHT"),
            from(0, "RIGHT"),
            from(4, "LEFT"),
        ] {
            assert!(payload(&make("COMMENT", "", vec![bad])).is_err());
        }
        let half = LineComment {
            start_side: None,
            ..from(4, "RIGHT")
        };
        assert!(payload(&make("COMMENT", "", vec![half])).is_err());
    }

    #[test]
    fn sends_every_comment_in_one_review_for_the_commit_on_screen() {
        let c = on(7, "[Q] ok?");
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
        assert!(payload(&make("APPROVE", "", vec![on(1, " ")])).is_err());
    }
}
