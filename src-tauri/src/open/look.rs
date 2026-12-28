//! What a PR from a branch would hold: its files, its commits, and the template of the repository.

use super::{Branch, is_branch};
use crate::{github, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// GitHub stops at this many files here and does not say so.
const MOST: usize = 300;
const TEMPLATES: &str =
    "query($o:String!,$r:String!){repository(owner:$o,name:$r){pullRequestTemplates{body}}}";

#[derive(Debug, Deserialize)]
struct Compared {
    commits: Vec<Commit>,
    files: Vec<Value>,
    behind: u64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Commit {
    oid: String,
    /// The whole message.
    text: String,
    #[serde(default, skip_serializing)]
    parents: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct Look {
    /// The oldest first.
    commits: Vec<Commit>,
    /// Null when there are too many to show.
    files: Option<Vec<Value>>,
    template: String,
    /// How many commits of the target it does not have.
    behind: u64,
    /// Whether each commit stands on the one before it, up to the one you asked for. Only then can it be cut in between.
    straight: bool,
}

/// GitHub gives the first 250 commits, and a merge brings in others that stand beside the line.
fn straight(commits: &[Commit], tip: &str) -> bool {
    commits.last().is_some_and(|c| c.oid == tip)
        && commits.iter().all(|c| c.parents.len() == 1)
        && commits
            .windows(2)
            .all(|two| two[1].parents[0] == two[0].oid)
}

/// With one template there is nothing to choose. With several, GitHub does not say which is meant.
fn the_template(found: &Value) -> String {
    let all = found["data"]["repository"]["pullRequestTemplates"].as_array();
    match all.map(Vec::as_slice) {
        Some([one]) => one["body"].as_str().unwrap_or_default().into(),
        _ => String::new(),
    }
}

fn from(compared: Compared, template: String, tip: &str) -> Look {
    Look {
        behind: compared.behind,
        straight: straight(&compared.commits, tip),
        commits: compared.commits,
        files: (compared.files.len() < MOST).then_some(compared.files),
        template,
    }
}

/// Stores the files as those of PR 0 at this commit, so that all that reads a PR can read them too.
pub fn look(store: &Store, at: &Branch, base: &str, commit: &str) -> Result<Look, String> {
    if !github::is_commit(commit) || !is_branch(base) {
        return Err("This is not a branch".into());
    }
    let url = format!(
        "repos/{}/{}/compare/{}...{commit}",
        at.owner,
        at.repo,
        github::encode(base)
    );
    let said = github::gh(&[
        "api",
        &url,
        "--jq",
        "{commits:[.commits[]|{oid:.sha,text:.commit.message,parents:[.parents[].sha]}],behind:.behind_by,files:[.files[]|{path:.filename,status,add:.additions,del:.deletions,patch}]}",
    ])
    .map_err(|e| match e.contains("404") {
        true => format!("There is no branch {base} to compare with"),
        false => e,
    })?;
    let compared = serde_json::from_str(&said).map_err(|e| e.to_string())?;
    let template = github::graphql(TEMPLATES, &[("o", &at.owner), ("r", &at.repo)])
        .map(|found| the_template(&found))
        .unwrap_or_default();
    let look = from(compared, template, commit);
    if let Some(files) = &look.files {
        let text = Value::Array(files.clone()).to_string();
        store.put(&github::files_key_into(&at.pr(0), commit, base), &text)?;
    }
    Ok(look)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_template_is_used_only_when_there_is_one() {
        let with = |all: Value| {
            the_template(&json!({ "data": { "repository": { "pullRequestTemplates": all } } }))
        };
        assert_eq!(with(json!([{ "body": "## Why" }])), "## Why");
        assert_eq!(with(json!([{ "body": "a" }, { "body": "b" }])), "");
        assert_eq!(with(Value::Null), "");
    }

    #[test]
    fn only_commits_in_one_line_can_be_cut() {
        let c = |oid: &str, parents: &[&str]| Commit {
            oid: oid.into(),
            text: String::new(),
            parents: parents.iter().map(|p| p.to_string()).collect(),
        };
        let line = [c("a", &["main"]), c("b", &["a"]), c("c", &["b"])];
        assert!(straight(&line, "c"));
        assert!(!straight(&line, "d"), "GitHub cut the list off");
        assert!(!straight(&[], "c"));
        assert!(!straight(&[c("a", &["main"]), c("c", &["main"])], "c"));
        let merged = [c("a", &["main"]), c("c", &["a", "x"])];
        assert!(!straight(&merged, "c"));
    }

    #[test]
    fn a_list_that_github_cut_off_is_not_taken_for_all_files() {
        let look = |n: usize| {
            let files = vec![json!({}); n];
            from(
                Compared {
                    commits: vec![],
                    files,
                    behind: 0,
                },
                String::new(),
                "abc",
            )
            .files
        };
        assert_eq!(look(2).map(|f| f.len()), Some(2));
        assert!(look(MOST).is_none());
    }
}
