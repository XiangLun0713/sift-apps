//! Marking ready, closing, reopening and merging your own PRs, the way the repository wants.

use crate::{
    github,
    pr::PrRef,
    stacks::merge::{self as stack, Under},
    write::mutate,
};
use serde::Serialize;
use serde_json::{Value, json};
use std::{thread, time::Duration};

const LOOK: &str = concat!(
    "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){viewerDefaultMergeMethod mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed defaultBranchRef{name} pullRequest(number:$n){id viewerDidAuthor state isDraft baseRefName headRefOid ",
    stack::fields!(),
    " mergeStateStatus isInMergeQueue isMergeQueueEnabled autoMergeRequest{enabledAt} viewerCanEnableAutoMerge reviewDecision mergeQueue{configuration{mergeMethod}} latestReviews(first:20){nodes{author{login} state}} reviewThreads(first:100){nodes{isResolved}} commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){totalCount nodes{... on CheckRun{name status conclusion} ... on StatusContext{context state}}}}}}}}}}"
);

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Way {
    /// Merges at once.
    Direct,
    /// Joins the merge queue.
    Queue,
    /// GitHub merges it once everything it waits for is done.
    Auto,
    /// It is in the queue or waiting to merge, and can be taken out.
    Stop,
    No,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Plan {
    pub way: Way,
    /// The methods to choose from, the usual one first. One for a queue, because the queue decides.
    pub methods: Vec<String>,
    /// What stands in the way, or what GitHub is waiting for.
    pub why: Vec<String>,
    /// Worth knowing before you confirm.
    pub warn: Vec<String>,
    pub base: String,
    pub passed: usize,
    pub failed: Vec<String>,
    pub running: Vec<String>,
    pub approved: Vec<String>,
    /// The layers of a stack that merge along, the lowest first.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub under: Vec<Under>,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

/// Asked by everything that changes a PR, right before it does.
fn yours(p: &Value) -> Result<(), String> {
    (p["viewerDidAuthor"] == true)
        .then_some(())
        .ok_or_else(|| "This is not your PR".into())
}

fn count(n: usize, one: &str, many: &str) -> String {
    format!("{n} {}", if n == 1 { one } else { many })
}

/// `rules` is what GitHub lists for the target branch.
fn plan(repo: &Value, rules: &Value) -> Plan {
    let pr = &repo["pullRequest"];
    let base = stack::target(pr).to_string();
    let (mut passed, mut failed, mut running) = (0, Vec::new(), Vec::new());
    for c in nodes(&pr["commits"]["nodes"][0]["commit"]["statusCheckRollup"]["contexts"]) {
        let name = c["name"].as_str().or(c["context"].as_str()).unwrap_or("?");
        match c["conclusion"].as_str().or(c["state"].as_str()) {
            Some("SUCCESS" | "NEUTRAL" | "SKIPPED") => passed += 1,
            None | Some("PENDING" | "EXPECTED" | "ACTION_REQUIRED") => {
                running.push(name.to_string())
            }
            Some(_) => failed.push(name.to_string()),
        }
    }
    let approved = nodes(&pr["latestReviews"])
        .filter(|r| r["state"] == "APPROVED")
        .map(|r| r["author"]["login"].as_str().unwrap_or("ghost").to_string())
        .collect();

    let rule = |kind: &str| {
        let all = rules.as_array().into_iter().flatten();
        all.filter(|r| r["type"] == kind)
            .map(|r| r["parameters"].clone())
            .collect::<Vec<_>>()
    };
    let mut methods: Vec<String> = [
        ("MERGE", "mergeCommitAllowed"),
        ("SQUASH", "squashMergeAllowed"),
        ("REBASE", "rebaseMergeAllowed"),
    ]
    .iter()
    .filter(|(_, flag)| repo[*flag] == true)
    .map(|(m, _)| m.to_string())
    .collect();
    for allowed in rule("pull_request") {
        if let Some(a) = allowed["allowed_merge_methods"].as_array() {
            methods.retain(|m| a.iter().any(|x| s(x).eq_ignore_ascii_case(m)));
        }
    }
    if !rule("required_linear_history").is_empty() {
        methods.retain(|m| m != "MERGE");
    }
    methods.sort_by_key(|m| m != s(&repo["viewerDefaultMergeMethod"]));

    let queue = pr["isMergeQueueEnabled"] == true;
    if queue {
        let by = s(&pr["mergeQueue"]["configuration"]["mergeMethod"]);
        methods = vec![if by.is_empty() { "MERGE" } else { by }.into()];
    }

    let mut why = Vec::new();
    match s(&pr["reviewDecision"]) {
        "REVIEW_REQUIRED" => why.push("It needs an approval".into()),
        "CHANGES_REQUESTED" => why.push("A reviewer asked for changes".into()),
        _ => {}
    }
    if !failed.is_empty() {
        why.push(count(failed.len(), "check failed", "checks failed"));
    }
    if !running.is_empty() {
        why.push(count(
            running.len(),
            "check is still running",
            "checks are still running",
        ));
    }
    let open = nodes(&pr["reviewThreads"])
        .filter(|t| t["isResolved"] == false)
        .count();
    if open > 0 {
        why.push(count(open, "open thread", "open threads"));
    }

    let mut warn = Vec::new();
    let main = s(&repo["defaultBranchRef"]["name"]);
    if base != main {
        warn.push(format!("This merges into {base}, not {main}"));
    }

    let state = s(&pr["mergeStateStatus"]);
    let can_wait = pr["viewerCanEnableAutoMerge"] == true && !(methods.is_empty());
    let way = if s(&pr["state"]) != "OPEN" {
        why = vec!["It is no longer open".into()];
        Way::No
    } else if pr["isInMergeQueue"] == true || !pr["autoMergeRequest"].is_null() {
        Way::Stop
    } else if pr["isDraft"] == true {
        why = vec!["It is still a draft".into()];
        Way::No
    } else if methods.is_empty() {
        why = vec!["The repository's rules leave no merge method".into()];
        Way::No
    } else {
        match state {
            "CLEAN" | "HAS_HOOKS" | "UNSTABLE" => {
                // None of these stop the merge, so they are only worth knowing.
                warn.append(&mut why);
                if queue { Way::Queue } else { Way::Direct }
            }
            "DIRTY" => {
                why.insert(0, format!("It conflicts with {base}"));
                Way::No
            }
            "UNKNOWN" => {
                why = vec!["GitHub is still working out if it can merge. Try again soon.".into()];
                Way::No
            }
            _ => {
                if state == "BEHIND" {
                    why.insert(0, format!("It is behind {base}"));
                }
                if why.is_empty() {
                    why.push("A rule of the repository blocks it".into());
                }
                if can_wait { Way::Auto } else { Way::No }
            }
        }
    };
    Plan {
        way,
        methods,
        why,
        warn,
        base,
        passed,
        failed,
        running,
        approved,
        under: Vec::new(),
    }
}

fn fetch(pr: &PrRef) -> Result<Value, String> {
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    for wait in [1, 2, 0] {
        let mut found = github::graphql(LOOK, &vars)?;
        let repo = found["data"]["repository"].take();
        let p = &repo["pullRequest"];
        if !p["id"].is_string() {
            return Err("GitHub does not know this PR".into());
        }
        yours(p)?;
        // GitHub works this out only after someone asks.
        if p["mergeStateStatus"] != "UNKNOWN" || p["state"] != "OPEN" || wait == 0 {
            return Ok(repo);
        }
        thread::sleep(Duration::from_secs(wait));
    }
    unreachable!()
}

fn planned(pr: &PrRef) -> Result<(Value, Plan), String> {
    let repo = fetch(pr)?;
    let p = &repo["pullRequest"];
    let rules = github::rules(pr, stack::target(p))?;
    let mut plan = plan(&repo, &rules);
    if p["stack"].is_object() {
        plan = stack::plan(p, &rules, plan)?;
    }
    Ok((repo, plan))
}

pub fn look(pr: &PrRef) -> Result<Plan, String> {
    planned(pr).map(|(_, p)| p)
}

/// The call for a confirmed plan. Refused when anything you confirmed is no longer true.
fn call(
    repo: &Value,
    plan: &Plan,
    way: &str,
    method: &str,
    commit: &str,
) -> Result<(&'static str, Value), String> {
    let p = &repo["pullRequest"];
    let id = &p["id"];
    yours(p)?;
    if json!(plan.way) != way {
        return Err(format!(
            "Its state has changed, so nothing was done. {}",
            plan.why.join(". ")
        )
        .trim()
        .into());
    }
    if plan.way == Way::Stop {
        return Ok(if p["isInMergeQueue"] == true {
            (
                "mutation($p:ID!){dequeuePullRequest(input:{id:$p}){clientMutationId}}",
                json!({ "p": id }),
            )
        } else {
            (
                "mutation($p:ID!){disablePullRequestAutoMerge(input:{pullRequestId:$p}){clientMutationId}}",
                json!({ "p": id }),
            )
        });
    }
    if !github::is_commit(commit) || s(&p["headRefOid"]) != commit {
        return Err(
            "There is a newer commit than the one on screen, so nothing was merged.".into(),
        );
    }
    if !plan.methods.iter().any(|m| m == method) {
        return Err("The repository does not allow this merge method".into());
    }
    let queue = p["isMergeQueueEnabled"] == true;
    match plan.way {
        Way::Queue => Ok((
            "mutation($p:ID!,$c:GitObjectID!){enqueuePullRequest(input:{pullRequestId:$p,expectedHeadOid:$c}){clientMutationId}}",
            json!({ "p": id, "c": commit }),
        )),
        Way::Direct => Ok((
            "mutation($p:ID!,$c:GitObjectID!,$m:PullRequestMergeMethod!){mergePullRequest(input:{pullRequestId:$p,expectedHeadOid:$c,mergeMethod:$m}){clientMutationId}}",
            json!({ "p": id, "c": commit, "m": method }),
        )),
        // The queue has its own method and refuses another one.
        Way::Auto if queue => Ok((
            "mutation($p:ID!,$c:GitObjectID!){enablePullRequestAutoMerge(input:{pullRequestId:$p,expectedHeadOid:$c}){clientMutationId}}",
            json!({ "p": id, "c": commit }),
        )),
        Way::Auto => Ok((
            "mutation($p:ID!,$c:GitObjectID!,$m:PullRequestMergeMethod!){enablePullRequestAutoMerge(input:{pullRequestId:$p,expectedHeadOid:$c,mergeMethod:$m}){clientMutationId}}",
            json!({ "p": id, "c": commit, "m": method }),
        )),
        Way::Stop | Way::No => Err(plan.why.join(". ")),
    }
}

/// `under` are the layers you confirmed along with it. None for a PR that is in no stack.
pub fn merge(
    pr: &PrRef,
    way: &str,
    method: &str,
    commit: &str,
    under: &[Under],
) -> Result<(), String> {
    let (repo, plan) = planned(pr)?;
    let (query, vars) = call(&repo, &plan, way, method, commit)?;
    if plan.way != Way::Stop {
        if plan.under != under {
            return Err(
                "The layers under it have changed since you looked, so nothing was merged.".into(),
            );
        }
        if repo["pullRequest"]["stack"].is_object() {
            return stack::merge(pr, plan.way, method, commit);
        }
    }
    mutate(query, vars)
}

/// Closes without merging, or opens a closed one again.
fn door(p: &Value, open: bool) -> Result<&'static str, String> {
    yours(p)?;
    match (open, s(&p["state"])) {
        (false, "OPEN") => {
            Ok("mutation($p:ID!){closePullRequest(input:{pullRequestId:$p}){clientMutationId}}")
        }
        (true, "CLOSED") if p["headRef"].is_null() => {
            Err("Its branch was deleted, so GitHub cannot open it again".into())
        }
        (true, "CLOSED") if p["viewerCanReopen"] != true => Err(
            "GitHub cannot open it again. The branch may have been rewritten, or have another PR."
                .into(),
        ),
        (true, "CLOSED") => {
            Ok("mutation($p:ID!){reopenPullRequest(input:{pullRequestId:$p}){clientMutationId}}")
        }
        (_, "MERGED") => Err("It is already merged".into()),
        (true, _) => Err("It is already open".into()),
        (false, _) => Err("It is already closed".into()),
    }
}

pub fn set_open(pr: &PrRef, open: bool) -> Result<(), String> {
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    let found = github::graphql(
        "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){id viewerDidAuthor state viewerCanReopen headRef{name}}}}",
        &vars,
    )?;
    let p = &found["data"]["repository"]["pullRequest"];
    mutate(door(p, open)?, json!({ "p": p["id"] }))
}

/// Marks it as a draft, or as ready.
fn turned(p: &Value, draft: bool) -> Result<&'static str, String> {
    yours(p)?;
    if p["state"] != "OPEN" {
        return Err("It is no longer open".into());
    }
    Ok(if draft {
        "mutation($p:ID!){convertPullRequestToDraft(input:{pullRequestId:$p}){clientMutationId}}"
    } else {
        "mutation($p:ID!){markPullRequestReadyForReview(input:{pullRequestId:$p}){clientMutationId}}"
    })
}

pub fn set_draft(pr: &PrRef, draft: bool) -> Result<(), String> {
    let repo = fetch(pr)?;
    let p = &repo["pullRequest"];
    mutate(turned(p, draft)?, json!({ "p": p["id"] }))
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Behind {
    pub commits: u64,
    pub base: String,
    /// GitHub can bring the branch up to date. False when that would conflict.
    pub can: bool,
}

const BEHIND: &str = "query($o:String!,$r:String!,$n:Int!,$h:String!){repository(owner:$o,name:$r){pullRequest(number:$n){id viewerDidAuthor state headRefOid headRefName baseRefName mergeable baseRef{compare(headRef:$h){behindBy}}}}}";

fn compared(pr: &PrRef, branch: &str) -> Result<Value, String> {
    let n = pr.number.to_string();
    let vars = [
        ("o", &*pr.owner),
        ("r", &*pr.repo),
        ("n", &*n),
        ("h", branch),
    ];
    let mut found = github::graphql(BEHIND, &vars)?;
    let p = found["data"]["repository"]["pullRequest"].take();
    yours(&p)?;
    Ok(p)
}

fn how_far(p: &Value) -> Behind {
    Behind {
        commits: p["baseRef"]["compare"]["behindBy"].as_u64().unwrap_or(0),
        base: s(&p["baseRefName"]).into(),
        // GitHub's own field for this is false wherever the repository hides its update button.
        can: p["mergeable"] != "CONFLICTING" && p["state"] == "OPEN",
    }
}

/// How many commits of the target branch your PR does not have yet.
pub fn behind(pr: &PrRef, branch: &str) -> Result<Behind, String> {
    compared(pr, branch).map(|p| how_far(&p))
}

/// Refused when the update is no longer needed, or not for the commit on screen.
fn may_update(p: &Value, branch: &str, commit: &str) -> Result<(), String> {
    yours(p)?;
    let now = how_far(p);
    if s(&p["headRefName"]) != branch || !github::is_commit(commit) || s(&p["headRefOid"]) != commit
    {
        return Err(
            "There is a newer commit than the one on screen, so nothing was changed.".into(),
        );
    }
    if now.commits == 0 {
        return Err(format!("It already has everything from {}", now.base));
    }
    if !now.can {
        return Err(format!("GitHub cannot merge {} into it", now.base));
    }
    Ok(())
}

/// Merges the target branch into yours. Never a rebase, because that would break your local copy.
pub fn update(pr: &PrRef, branch: &str, commit: &str) -> Result<(), String> {
    let p = compared(pr, branch)?;
    may_update(&p, branch, commit)?;
    mutate(
        "mutation($p:ID!,$c:GitObjectID!){updatePullRequestBranch(input:{pullRequestId:$p,expectedHeadOid:$c,updateMethod:MERGE}){clientMutationId}}",
        json!({ "p": p["id"], "c": commit }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const OID: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    fn repo(over: Value) -> Value {
        let mut pr = json!({
            "id": "PR_1", "viewerDidAuthor": true, "state": "OPEN", "isDraft": false, "baseRefName": "main", "headRefOid": OID, "mergeStateStatus": "CLEAN",
            "isInMergeQueue": false, "isMergeQueueEnabled": false, "autoMergeRequest": null, "viewerCanEnableAutoMerge": false,
            "reviewDecision": "APPROVED", "mergeQueue": null, "latestReviews": { "nodes": [{ "author": { "login": "lee" }, "state": "APPROVED" }] },
            "reviewThreads": { "nodes": [] }, "commits": { "nodes": [{ "commit": { "statusCheckRollup": { "contexts": { "nodes": [{ "name": "unit", "conclusion": "SUCCESS" }] } } } }] },
        });
        for (k, v) in over.as_object().unwrap() {
            pr[k] = v.clone();
        }
        json!({ "viewerDefaultMergeMethod": "SQUASH", "mergeCommitAllowed": true, "squashMergeAllowed": true, "rebaseMergeAllowed": false, "defaultBranchRef": { "name": "main" }, "pullRequest": pr })
    }

    fn way(over: Value) -> Way {
        plan(&repo(over), &json!([])).way
    }

    #[test]
    fn follows_the_repository() {
        assert_eq!(way(json!({})), Way::Direct);
        assert_eq!(way(json!({ "isMergeQueueEnabled": true })), Way::Queue);
        let blocked = json!({ "mergeStateStatus": "BLOCKED", "reviewDecision": "REVIEW_REQUIRED" });
        assert_eq!(way(blocked.clone()), Way::No);
        let mut waits = blocked;
        waits["viewerCanEnableAutoMerge"] = true.into();
        assert_eq!(way(waits), Way::Auto);
        assert_eq!(way(json!({ "isInMergeQueue": true })), Way::Stop);
        assert_eq!(
            way(json!({ "autoMergeRequest": { "enabledAt": "x" } })),
            Way::Stop
        );
    }

    #[test]
    fn never_merges_a_draft_a_conflict_or_a_closed_pr() {
        let auto = |mut v: Value| {
            v["viewerCanEnableAutoMerge"] = true.into();
            way(v)
        };
        assert_eq!(auto(json!({ "isDraft": true })), Way::No);
        assert_eq!(auto(json!({ "mergeStateStatus": "DIRTY" })), Way::No);
        assert_eq!(auto(json!({ "mergeStateStatus": "UNKNOWN" })), Way::No);
        assert_eq!(auto(json!({ "state": "MERGED" })), Way::No);
    }

    #[test]
    fn the_rules_decide_the_methods() {
        let methods = |rules: Value| plan(&repo(json!({})), &rules).methods;
        assert_eq!(methods(json!([])), ["SQUASH", "MERGE"]);
        assert_eq!(
            methods(json!([{ "type": "required_linear_history" }])),
            ["SQUASH"]
        );
        let only = json!([{ "type": "pull_request", "parameters": { "allowed_merge_methods": ["merge"] } }]);
        assert_eq!(methods(only), ["MERGE"]);
        let queue = repo(
            json!({ "isMergeQueueEnabled": true, "mergeQueue": { "configuration": { "mergeMethod": "REBASE" } } }),
        );
        assert_eq!(plan(&queue, &json!([])).methods, ["REBASE"]);
    }

    #[test]
    fn says_what_is_wrong_in_words() {
        let checks = json!({ "nodes": [{ "commit": { "statusCheckRollup": { "contexts": { "nodes": [
            { "name": "unit", "conclusion": "FAILURE" }, { "name": "e2e", "status": "IN_PROGRESS", "conclusion": null }, { "context": "lint", "state": "SUCCESS" }, { "name": "old", "conclusion": "SKIPPED" }] } } } }] });
        let threads = json!({ "nodes": [{ "isResolved": false }, { "isResolved": true }] });
        let over = json!({ "mergeStateStatus": "BLOCKED", "commits": checks, "reviewThreads": threads, "baseRefName": "feat/a" });
        let p = plan(&repo(over.clone()), &json!([]));
        assert_eq!(
            p.why,
            [
                "1 check failed",
                "1 check is still running",
                "1 open thread"
            ]
        );
        assert_eq!(p.warn, ["This merges into feat/a, not main"]);
        assert_eq!(
            (p.passed, p.failed, p.running),
            (2, vec!["unit".to_string()], vec!["e2e".to_string()])
        );
        let mut unstable = over;
        unstable["mergeStateStatus"] = "UNSTABLE".into();
        let p = plan(&repo(unstable), &json!([]));
        assert_eq!((p.way, p.why.len(), p.warn.len()), (Way::Direct, 0, 4));
    }

    #[test]
    fn closes_and_reopens_only_your_own() {
        let p = |state: &str, over: Value| {
            let mut p = json!({ "viewerDidAuthor": true, "state": state, "viewerCanReopen": true, "headRef": { "name": "a" } });
            for (k, v) in over.as_object().unwrap() {
                p[k] = v.clone();
            }
            p
        };
        let none = || json!({});
        assert!(
            door(&p("OPEN", none()), false)
                .unwrap()
                .contains("closePullRequest")
        );
        assert!(
            door(&p("CLOSED", none()), true)
                .unwrap()
                .contains("reopenPullRequest")
        );
        for (state, over, open, why) in [
            (
                "OPEN",
                json!({ "viewerDidAuthor": false }),
                false,
                "not your PR",
            ),
            ("CLOSED", json!({ "headRef": null }), true, "deleted"),
            (
                "CLOSED",
                json!({ "viewerCanReopen": false }),
                true,
                "cannot open it again",
            ),
            ("MERGED", none(), true, "merged"),
            ("MERGED", none(), false, "merged"),
            ("OPEN", none(), true, "already open"),
            ("CLOSED", none(), false, "already closed"),
        ] {
            let e = door(&p(state, over), open).unwrap_err();
            assert!(e.contains(why), "{e}");
        }
    }

    #[test]
    fn turns_only_your_own_open_pr_into_a_draft_or_ready() {
        let p = |own: bool, state: &str| json!({ "viewerDidAuthor": own, "state": state });
        let sent = |draft| turned(&p(true, "OPEN"), draft).unwrap();
        assert!(sent(true).contains("convertPullRequestToDraft"));
        assert!(sent(false).contains("markPullRequestReadyForReview"));
        for draft in [true, false] {
            let e = turned(&p(false, "OPEN"), draft).unwrap_err();
            assert!(e.contains("not your PR"), "{e}");
            assert!(turned(&p(true, "MERGED"), draft).is_err());
        }
    }

    #[test]
    fn does_only_what_was_confirmed() {
        let r = repo(json!({}));
        let p = plan(&r, &json!([]));
        let (query, vars) = call(&r, &p, "direct", "SQUASH", OID).unwrap();
        assert!(query.contains("mergePullRequest"));
        assert_eq!(vars, json!({ "p": "PR_1", "c": OID, "m": "SQUASH" }));
        assert!(call(&r, &p, "queue", "SQUASH", OID).is_err(), "another way");
        assert!(
            call(&r, &p, "direct", "REBASE", OID).is_err(),
            "method not allowed"
        );
        assert!(
            call(&r, &p, "direct", "SQUASH", &"b".repeat(40)).is_err(),
            "pushed since"
        );
        let other = repo(json!({ "viewerDidAuthor": false }));
        let e = call(&other, &p, "direct", "SQUASH", OID).unwrap_err();
        assert!(e.contains("not your PR"), "{e}");
        let blocked = repo(json!({ "mergeStateStatus": "BLOCKED" }));
        let p = plan(&blocked, &json!([]));
        for way in ["no", "direct"] {
            assert!(call(&blocked, &p, way, "SQUASH", OID).is_err());
        }
    }

    #[test]
    fn a_queue_is_joined_and_left() {
        let r = repo(json!({ "isMergeQueueEnabled": true }));
        let p = plan(&r, &json!([]));
        let (query, vars) = call(&r, &p, "queue", "MERGE", OID).unwrap();
        assert!(query.contains("enqueuePullRequest") && vars["m"].is_null());
        let r = repo(json!({ "isMergeQueueEnabled": true, "isInMergeQueue": true }));
        let p = plan(&r, &json!([]));
        assert!(
            call(&r, &p, "stop", "", "")
                .unwrap()
                .0
                .contains("dequeuePullRequest")
        );
        let r = repo(
            json!({ "isMergeQueueEnabled": true, "mergeStateStatus": "BLOCKED", "viewerCanEnableAutoMerge": true }),
        );
        let p = plan(&r, &json!([]));
        let (query, vars) = call(&r, &p, "auto", "MERGE", OID).unwrap();
        assert!(query.contains("enablePullRequestAutoMerge") && vars["m"].is_null());
    }

    #[test]
    fn updates_only_the_commit_on_screen_and_only_when_it_helps() {
        let p = |over: Value| {
            let mut p = json!({ "viewerDidAuthor": true, "state": "OPEN", "headRefOid": OID, "headRefName": "feat/a", "baseRefName": "main", "mergeable": "MERGEABLE", "baseRef": { "compare": { "behindBy": 3 } } });
            for (k, v) in over.as_object().unwrap() {
                p[k] = v.clone();
            }
            p
        };
        assert_eq!(may_update(&p(json!({})), "feat/a", OID), Ok(()));
        for (over, why) in [
            (json!({ "viewerDidAuthor": false }), "not your PR"),
            (json!({ "headRefOid": "b".repeat(40) }), "newer commit"),
            (json!({ "mergeable": "CONFLICTING" }), "cannot merge main"),
            (json!({ "state": "MERGED" }), "cannot merge main"),
            (
                json!({ "baseRef": { "compare": { "behindBy": 0 } } }),
                "already has",
            ),
            (json!({ "baseRef": null }), "already has"),
        ] {
            let e = may_update(&p(over), "feat/a", OID).unwrap_err();
            assert!(e.contains(why), "{e}");
        }
        assert!(may_update(&p(json!({})), "feat/b", OID).is_err());
    }

    /// `SIFT_PR=owner/repo/1 cargo test look_at_a_real_pr -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn look_at_a_real_pr() {
        for pr in std::env::var("SIFT_PR").unwrap().split(',') {
            let pr = PrRef::parse(&format!("sift://pr/{pr}")).unwrap();
            println!("{pr} {:#?}", look(&pr));
        }
    }
}
