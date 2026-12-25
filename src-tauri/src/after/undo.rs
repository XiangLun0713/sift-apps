//! A revert: a new PR that takes a merged one of yours out again.

use crate::{github, pr::PrRef};
use serde_json::{Value, json};

/// What GitHub is asked for. Refused unless the PR is yours, and merged as you saw it.
pub(super) fn ask_for(p: &Value, commit: &str, title: &str, body: &str) -> Result<Value, String> {
    if p["viewerDidAuthor"] != true {
        return Err("This is not your PR".into());
    }
    if p["state"] != "MERGED" || !github::is_commit(commit) || p["mergeCommit"]["oid"] != commit {
        return Err("GitHub does not have it as merged like this, so nothing was opened".into());
    }
    if title.trim().is_empty() {
        return Err("Write a title first".into());
    }
    Ok(json!({ "query":
        "mutation($p:ID!,$t:String!,$b:String!){revertPullRequest(input:{pullRequestId:$p,title:$t,body:$b}){revertPullRequest{number}}}",
        "variables": { "p": p["id"], "t": title.trim(), "b": body } }))
}

pub fn open(pr: &PrRef, commit: &str, title: &str, body: &str) -> Result<u64, String> {
    let n = pr.number.to_string();
    let found = github::graphql(
        "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){id viewerDidAuthor state mergeCommit{oid}}}}",
        &[("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)],
    )?;
    let ask = ask_for(
        &found["data"]["repository"]["pullRequest"],
        commit,
        title,
        body,
    )?;
    let said = github::answer(&["api", "graphql", "--input", "-"], &ask)?;
    let said: Value = serde_json::from_str(&said).map_err(|e| e.to_string())?;
    said["data"]["revertPullRequest"]["revertPullRequest"]["number"]
        .as_u64()
        .ok_or_else(|| "GitHub did not say which PR it opened. Look there first.".into())
}
