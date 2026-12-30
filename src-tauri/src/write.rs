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

/// A comment on a whole file.
#[derive(Deserialize)]
pub struct FileComment {
    path: String,
    body: String,
}

#[derive(Deserialize)]
pub struct Review {
    event: String,
    body: String,
    comments: Vec<LineComment>,
    #[serde(default)]
    files: Vec<FileComment>,
    /// The commit that was on screen, so a push in between cannot be approved unseen.
    commit: String,
}

fn payload(r: &Review) -> Result<Value, String> {
    if !["APPROVE", "COMMENT", "REQUEST_CHANGES"].contains(&r.event.as_str()) {
        return Err(format!("Unknown review: {}", r.event));
    }
    if r.event != "APPROVE"
        && r.body.trim().is_empty()
        && r.comments.is_empty()
        && r.files.is_empty()
    {
        return Err("Write a comment first".into());
    }
    if r.comments
        .iter()
        .any(|c| c.body.trim().is_empty() || !["LEFT", "RIGHT"].contains(&c.side.as_str()))
    {
        return Err("A comment is empty or has no side".into());
    }
    if (r.files.iter()).any(|c| c.body.trim().is_empty() || c.path.is_empty()) {
        return Err("A comment on a file is empty".into());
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
    if !review.files.is_empty() {
        return in_steps(&url, body, &review.files, github::answer);
    }
    github::send(
        &["api", &url, "--method", "POST", "--input", "-", "--silent"],
        &body,
    )
}

/// GitHub takes a comment on a file only into a review that is not posted yet. So that one is made first, seen by nobody
/// else, and posted in one go at the end. When a step fails it is taken away again.
fn in_steps(
    url: &str,
    mut review: Value,
    files: &[FileComment],
    ask: impl Fn(&[&str], &Value) -> Result<String, String>,
) -> Result<(), String> {
    let (event, words) = (review["event"].take(), review["body"].take());
    let draft = json!({ "commit_id": review["commit_id"], "comments": review["comments"] });
    let made = ask(&["api", url, "--method", "POST", "--input", "-"], &draft)?;
    let made: Value = serde_json::from_str(&made).map_err(|e| e.to_string())?;
    let id = &made["node_id"];
    let ask_for = |query: &str, vars: Value, answer: &str| {
        let body = json!({ "query": query, "variables": vars });
        let said = ask(&["api", "graphql", "--input", "-"], &body)?;
        let said: Value = serde_json::from_str(&said).map_err(|e| e.to_string())?;
        // GitHub can leave a comment out without calling it an error.
        match said.pointer(answer) {
            Some(x) if !x.is_null() => Ok(()),
            _ => Err("GitHub did not take it".to_string()),
        }
    };
    let rest = || {
        for f in files {
            ask_for(
                "mutation($r:ID!,$p:String!,$b:String!){addPullRequestReviewThread(input:{pullRequestReviewId:$r,path:$p,body:$b,subjectType:FILE}){thread{id}}}",
                json!({ "r": id, "p": f.path, "b": f.body }),
                "/data/addPullRequestReviewThread/thread/id",
            )
            .map_err(|e| format!("The comment on {}: {e}", f.path))?;
        }
        ask_for(
            "mutation($r:ID!,$e:PullRequestReviewEvent!,$b:String!){submitPullRequestReview(input:{pullRequestReviewId:$r,event:$e,body:$b}){pullRequestReview{id}}}",
            json!({ "r": id, "e": event, "b": words }),
            "/data/submitPullRequestReview/pullRequestReview/id",
        )
    };
    rest().map_err(|e| {
        let own = format!("{url}/{}", made["id"]);
        match ask(
            &["api", &own, "--method", "DELETE", "--input", "-"],
            &json!({}),
        ) {
            Ok(_) => format!("Nothing was posted. {e}"),
            Err(_) => format!(
                "Look at the PR on GitHub, where a review that is not posted may be left. {e}"
            ),
        }
    })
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
            files: vec![],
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

    /// Posts a review with one comment on a file, on a GitHub that says no to the step with `bad` in it.
    fn steps(bad: &str) -> (Result<(), String>, Vec<String>) {
        let mut r = make("COMMENT", "All in all", vec![on(7, "Look")]);
        r.files = vec![FileComment {
            path: "b.png".into(),
            body: "Too big".into(),
        }];
        let asked = std::cell::RefCell::new(Vec::new());
        let done = in_steps("u/reviews", payload(&r).unwrap(), &r.files, |args, body| {
            let step = format!("{} {body}", args[1..].join(" "));
            let no = !bad.is_empty() && step.contains(bad);
            asked.borrow_mut().push(step);
            match no {
                true => Err("no".into()),
                false => Ok(json!({ "id": 5, "node_id": "R5", "data": {
                    "addPullRequestReviewThread": { "thread": { "id": "T" } },
                    "submitPullRequestReview": { "pullRequestReview": { "id": "R5" } }
                } })
                .to_string()),
            }
        });
        (done, asked.into_inner())
    }

    #[test]
    fn a_comment_on_a_file_goes_out_with_the_rest_of_the_review() {
        let (done, asked) = steps("");
        assert!(done.is_ok());
        assert_eq!(asked.len(), 3);
        assert!(!asked[0].contains("event"), "it would be posted too early");
        assert!(asked[0].contains("Look"));
        assert!(asked[1].contains("subjectType:FILE") && asked[1].contains("Too big"));
        assert!(asked[2].contains("submitPullRequestReview") && asked[2].contains("All in all"));
    }

    #[test]
    fn a_review_that_fails_half_way_is_taken_away() {
        for bad in ["subjectType", "submitPull"] {
            let (done, asked) = steps(bad);
            assert!(done.unwrap_err().starts_with("Nothing was posted"));
            assert!(
                asked
                    .last()
                    .unwrap()
                    .starts_with("u/reviews/5 --method DELETE")
            );
        }
        let (done, asked) = steps("u/reviews --method");
        assert!(done.is_err());
        assert_eq!(asked.len(), 1, "a review it did not make is never deleted");
    }

    #[test]
    fn an_empty_comment_on_a_file_is_refused() {
        let mut r = make("APPROVE", "", vec![]);
        r.files = vec![FileComment {
            path: "a.ts".into(),
            body: " ".into(),
        }];
        assert!(payload(&r).is_err());
    }
}
