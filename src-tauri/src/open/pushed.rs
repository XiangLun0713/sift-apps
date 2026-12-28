//! Finds the branches you pushed that have no PR. GitHub has no list of them, so it is put together from what you did
//! in each repository.

use super::Branch;
use crate::{config::Config, github, pr::is_name, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::HashSet,
    sync::{
        Mutex,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
};

/// One or two questions to GitHub for each, so only so many are looked at.
const REPOS: usize = 30;
const BRANCHES: usize = 30;

/// Compared from the branch to the main one, because GitHub answers with an error when it has to compare a branch that
/// is gone. What the main one is behind is what the branch has more.
const REF: &str = "query($o:String!,$r:String!,$b:String!,$q:String!){repository(owner:$o,name:$r){pullRequests(first:20,baseRefName:$b){totalCount nodes{state viewerDidAuthor}} ref(qualifiedName:$q){compare(headRef:\"HEAD\"){behindBy} target{oid ... on Commit{messageHeadline}} associatedPullRequests(last:20){nodes{number state viewerDidAuthor headRefOid baseRefName}}}}}";

#[derive(Debug, PartialEq, Serialize)]
pub struct Pushed {
    at: Branch,
    commit: String,
    /// The first line of its newest commit.
    title: String,
    /// The branch it most likely goes into.
    base: String,
    pushed: String,
    commits: u64,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct Repo {
    /// Whether issues are turned on.
    pub issues: bool,
    owner: String,
    repo: String,
    base: String,
    at: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Push {
    branch: String,
    at: String,
    gone: bool,
}

/// Asks about several things at once, and keeps their order. What fails is told apart from what is not there.
pub fn each<T: Sync, R: Send>(
    all: &[T],
    ask: impl Fn(&T) -> Result<R, String> + Sync,
) -> Vec<Result<R, String>> {
    let (next, done) = (AtomicUsize::new(0), Mutex::new(Vec::new()));
    thread::scope(|t| {
        for _ in 0..6 {
            t.spawn(|| {
                loop {
                    let i = next.fetch_add(1, Ordering::Relaxed);
                    let Some(one) = all.get(i) else { break };
                    let answer = ask(one);
                    done.lock().unwrap().push((i, answer));
                }
            });
        }
    });
    let mut done = done.into_inner().unwrap();
    done.sort_by_key(|(i, _)| *i);
    done.into_iter().map(|(_, r)| r).collect()
}

/// Where you can push, of the repositories you allow, the one with the latest push first.
pub fn repos(config: &Config) -> Result<Vec<Repo>, String> {
    let said = github::gh(&[
        "api",
        "user/repos?sort=pushed&per_page=100",
        "--jq",
        "[.[]|select((.archived|not) and .permissions.push)|{owner:.owner.login,repo:.name,base:.default_branch,issues:.has_issues,at:.pushed_at}]",
    ])?;
    let mut all: Vec<Repo> = serde_json::from_str(&said).map_err(|e| e.to_string())?;
    all.retain(|r| config.has(&r.owner, &r.repo));
    all.truncate(REPOS);
    Ok(all)
}

/// What you pushed to a repository. It is asked again only after someone pushed there.
fn pushes(store: &Store, repo: &Repo, me: &str) -> Result<Vec<Push>, String> {
    let key = format!("pushes:{}/{}:{me}", repo.owner, repo.repo);
    let known: Option<(String, Vec<Push>)> =
        (store.get(&key)).and_then(|k| serde_json::from_str(&k).ok());
    if let Some((at, all)) = known
        && at == repo.at
    {
        return Ok(all);
    }
    let url = format!(
        "repos/{}/{}/activity?actor={me}&time_period=month&per_page=100",
        repo.owner, repo.repo
    );
    let said = github::gh(&[
        "api",
        &url,
        "--jq",
        "[.[]|select(.ref|startswith(\"refs/heads/\"))|{branch:.ref[11:],at:.timestamp,gone:(.activity_type==\"branch_deletion\")}]",
    ])?;
    let all: Vec<Push> = serde_json::from_str(&said).map_err(|e| e.to_string())?;
    let all = newest(all, &repo.base);
    store.put(&key, &json!([repo.at, all]).to_string())?;
    Ok(all)
}

/// The last thing you did to each branch, the newest first. A deleted one and the main one are left out.
fn newest(mut all: Vec<Push>, base: &str) -> Vec<Push> {
    all.sort_by(|a, b| b.at.cmp(&a.at));
    let mut seen = HashSet::new();
    all.retain(|p| seen.insert(p.branch.clone()));
    all.retain(|p| !p.gone && p.branch != base);
    all
}

/// The branch as it is now: its commit, its PRs, and whether other PRs go into it.
pub fn ask(at: &Branch) -> Result<Value, String> {
    let full = format!("refs/heads/{}", at.branch);
    let vars = [
        ("o", &*at.owner),
        ("r", &*at.repo),
        ("b", &*at.branch),
        ("q", &*full),
    ];
    Ok(github::graphql(REF, &vars)?["data"]["repository"].take())
}

pub fn prs(found: &Value) -> impl Iterator<Item = &Value> {
    let nodes = found["associatedPullRequests"]["nodes"].as_array();
    nodes.into_iter().flatten()
}

pub fn is_open(found: &Value) -> bool {
    prs(found).any(|p| p["state"] == "OPEN")
}

/// Whether it is a branch that PRs go into, as a main one is. When all of them are open and yours, it is the layer
/// below them, and that one has no PR yet.
fn is_target(repo: &Value) -> bool {
    let into = &repo["pullRequests"];
    let all = into["nodes"].as_array().map_or(&[][..], Vec::as_slice);
    let yours = all
        .iter()
        .all(|p| p["state"] == "OPEN" && p["viewerDidAuthor"] == true);
    into["totalCount"].as_u64().unwrap_or(0) > if yours { all.len() as u64 } else { 0 }
}

/// A branch that needs a PR, or nothing: it is gone, it has one, what is on it was merged or closed already, or it is
/// itself a branch that PRs go into.
fn needs_one(at: &Branch, push: &str, base: &str, repo: &Value) -> Option<Pushed> {
    let found = &repo["ref"];
    let commit = found["target"]["oid"].as_str()?;
    let had = is_open(found) || prs(found).any(|p| p["headRefOid"] == commit);
    let commits = (found["compare"]["behindBy"].as_u64()).unwrap_or(1);
    (!had && !is_target(repo) && commits > 0).then(|| Pushed {
        at: at.clone(),
        commit: commit.into(),
        title: (found["target"]["messageHeadline"].as_str())
            .unwrap_or(&at.branch)
            .into(),
        base: base.into(),
        pushed: push.into(),
        commits,
    })
}

pub fn all(store: &Store, config: &Config, me: &str) -> Result<Vec<Pushed>, String> {
    if !is_name(me) {
        return Err("Sift does not know your login yet".into());
    }
    let repos = repos(config)?;
    let mut asked: Vec<(Branch, Push, &str)> = Vec::new();
    let mut problem = None;
    for (repo, found) in repos.iter().zip(each(&repos, |r| pushes(store, r, me))) {
        match found {
            Ok(all) => asked.extend(all.into_iter().map(|p| {
                let at = Branch {
                    owner: repo.owner.clone(),
                    repo: repo.repo.clone(),
                    branch: p.branch.clone(),
                };
                (at, p, &*repo.base)
            })),
            Err(e) => problem = Some(format!("{}: {e}", repo.repo)),
        }
    }
    asked.sort_by(|a, b| b.1.at.cmp(&a.1.at));
    asked.truncate(BRANCHES);
    let mut found = Vec::new();
    for ((at, push, base), now) in asked.iter().zip(each(&asked, |(at, ..)| ask(at))) {
        match now {
            Ok(now) => found.extend(needs_one(at, &push.at, base, &now)),
            Err(e) => problem = Some(format!("{}: {e}", at.repo)),
        }
    }
    match problem {
        // One repository that refuses must not hide the others.
        Some(e) if found.is_empty() => Err(e),
        _ => Ok(found),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn push(branch: &str, at: &str, gone: bool) -> Push {
        Push {
            branch: branch.into(),
            at: at.into(),
            gone,
        }
    }

    #[test]
    fn each_branch_counts_once_as_you_left_it() {
        let all = vec![
            push("fix/a", "2026-01-01", false),
            push("main", "2026-01-05", false),
            push("fix/b", "2026-01-03", true),
            push("fix/b", "2026-01-02", false),
            push("fix/a", "2026-01-04", false),
        ];
        assert_eq!(newest(all, "main"), [push("fix/a", "2026-01-04", false)]);
    }

    #[test]
    fn a_branch_is_listed_only_while_it_needs_a_pr() {
        let at = Branch {
            owner: "acme".into(),
            repo: "web".into(),
            branch: "fix/a".into(),
        };
        let repo = |prs: Value, into: u64, ahead: u64| {
            json!({
                "pullRequests": { "totalCount": into },
                "ref": { "compare": { "behindBy": ahead }, "target": { "oid": "new", "messageHeadline": "Say it" }, "associatedPullRequests": { "nodes": prs } },
            })
        };
        let needs = |r: Value| needs_one(&at, "2026-01-04", "main", &r).is_some();
        let pr = |state: &str, oid: &str| json!([{ "state": state, "headRefOid": oid }]);
        assert!(needs(repo(json!([]), 0, 2)));
        assert!(
            needs(repo(pr("MERGED", "old"), 0, 1)),
            "new work after a merge"
        );
        assert!(!needs(repo(pr("OPEN", "old"), 0, 2)));
        assert!(!needs(repo(pr("CLOSED", "new"), 0, 2)));
        assert!(!needs(repo(json!([]), 3, 2)), "others go into it");
        assert!(!needs(repo(json!([]), 0, 0)), "nothing on it");
        assert!(!needs(json!({ "ref": null })), "deleted");
    }

    #[test]
    fn a_layer_without_a_pr_is_listed_when_only_your_own_open_ones_stand_on_it() {
        let at = Branch {
            owner: "acme".into(),
            repo: "web".into(),
            branch: "feat/below".into(),
        };
        let listed = |total: u64, into: Value| {
            let repo = json!({
                "pullRequests": { "totalCount": total, "nodes": into },
                "ref": { "compare": { "behindBy": 1 }, "target": { "oid": "new", "messageHeadline": "Say it" }, "associatedPullRequests": { "nodes": [] } },
            });
            needs_one(&at, "2026-01-04", "main", &repo).is_some()
        };
        let pr = |state: &str, yours: bool| json!({ "state": state, "viewerDidAuthor": yours });
        assert!(listed(1, json!([pr("OPEN", true)])));
        assert!(listed(2, json!([pr("OPEN", true), pr("OPEN", true)])));
        assert!(!listed(2, json!([pr("OPEN", true), pr("OPEN", false)])));
        assert!(!listed(1, json!([pr("MERGED", true)])), "as a main one is");
        assert!(
            !listed(40, json!([pr("OPEN", true)])),
            "more than were read"
        );
    }

    #[test]
    fn a_branch_that_is_gone_is_not_compared_by_name() {
        assert!(!REF.contains("headRef:$b"), "GitHub answers with an error");
    }

    #[test]
    fn answers_come_back_in_the_order_they_were_asked() {
        let all: Vec<usize> = (0..40).collect();
        let done = each(&all, |i| {
            if i % 2 == 0 {
                Ok(*i)
            } else {
                Err(i.to_string())
            }
        });
        assert_eq!((&done[4], &done[5]), (&Ok(4), &Err("5".into())));
        assert_eq!(done.len(), 40);
    }

    #[test]
    fn a_repository_nobody_pushed_to_is_not_asked_about_again() {
        let store = Store::memory();
        let repo = Repo {
            issues: true,
            owner: "acme".into(),
            repo: "web".into(),
            base: "main".into(),
            at: "then".into(),
        };
        let known = vec![push("fix/a", "2026-01-04", false)];
        store
            .put("pushes:acme/web:robin", &json!(["then", known]).to_string())
            .unwrap();
        assert_eq!(pushes(&store, &repo, "robin"), Ok(known));
    }
}
