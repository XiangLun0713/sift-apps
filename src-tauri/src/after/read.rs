//! What GitHub says about a merge and the commits around it.

use super::{
    Merged,
    line::{By, First, Line, Named, State, Verdict, first, judge, verdict},
};
use crate::{github, pr::PrRef, stacks::named};
use serde_json::Value;
use std::collections::BTreeMap;

const LINE: &str = "query($o:String!,$r:String!,$b:String!,$c:GitObjectID!){repository(owner:$o,name:$r){ref(qualifiedName:$b){target{...H}} object(oid:$c){...H}}} fragment H on Commit{history(first:50){nodes{oid parents(first:1){nodes{oid}} statusCheckRollup{contexts(last:1){checkRunCountsByState{state count} statusContextCountsByState{state count}}}}}}";
const NAMES: &str = "fragment N on Commit{oid associatedPullRequests(first:5){nodes{number title author{login} mergeCommit{oid} repository{name owner{login}}}} statusCheckRollup{contexts(first:100){pageInfo{hasNextPage} nodes{... on CheckRun{databaseId name status conclusion detailsUrl checkSuite{workflowRun{workflow{name}}}} ... on StatusContext{context state targetUrl}}}}}";

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

/// A merge into another branch is one layer of a stack, and is not live yet.
pub fn found(pr: &Value) -> Option<Merged> {
    let base = s(&pr["baseRefName"]);
    let commit = s(&pr["mergeCommit"]["oid"]);
    let live = pr["repository"]["defaultBranchRef"]["name"] == base && github::is_commit(commit);
    Some(Merged {
        pr: named(pr).filter(|_| live)?,
        title: s(&pr["title"]).into(),
        base: base.into(),
        commit: commit.into(),
        at: s(&pr["mergedAt"]).into(),
        state: State::Waiting { running: false },
        told: false,
        dropped: false,
        revert: None,
    })
}

/// The commits that were the branch itself, without those a merge brought along. Those have results from their own PR.
pub(super) fn trunk(history: &Value) -> Vec<(String, Verdict)> {
    let all: BTreeMap<&str, &Value> = nodes(history).map(|c| (s(&c["oid"]), c)).collect();
    let mut next = nodes(history).next();
    let mut out = Vec::new();
    while let Some(c) = next {
        let found = &c["statusCheckRollup"]["contexts"];
        let counts = ["checkRunCountsByState", "statusContextCountsByState"];
        let counts = counts.iter().flat_map(|k| found[*k].as_array());
        let states = counts.flatten().filter(|c| c["count"] != 0);
        out.push((s(&c["oid"]).into(), verdict(states.map(|c| s(&c["state"])))));
        let parent = nodes(&c["parents"]).next().map(|p| s(&p["oid"]));
        next = parent.and_then(|p| all.get(p).copied());
    }
    out
}

pub(super) fn line(repo: &Value, commit: &str) -> Option<Line> {
    let mut commits = trunk(&repo["ref"]["target"]["history"]);
    let older = trunk(&repo["object"]["history"]);
    if let Some(at) = commits.iter().position(|(oid, _)| oid == commit) {
        commits.truncate(at);
        commits.extend(older);
        return Some(Line {
            commits,
            at,
            gap: false,
        });
    }
    let at = commits.len();
    commits.extend(older);
    (at < commits.len()).then_some(Line {
        commits,
        at,
        gap: true,
    })
}

pub(super) fn with_names(commit: &Value) -> Named {
    let oid = s(&commit["oid"]);
    // Of a PR that was rebased in, only the last commit is its merge commit.
    let own = |p: &&Value| p["mergeCommit"]["oid"] == oid;
    let merged = |p: &&Value| p["mergeCommit"]["oid"].is_string();
    let prs = || nodes(&commit["associatedPullRequests"]);
    let by = prs().find(own).or_else(|| prs().find(merged));
    let by = by.and_then(|p| {
        Some(By {
            pr: named(p)?,
            title: s(&p["title"]).into(),
            who: p["author"]["login"].as_str().unwrap_or("ghost").into(),
        })
    });
    let found = &commit["statusCheckRollup"]["contexts"];
    let mut newest: BTreeMap<String, &Value> = BTreeMap::new();
    for c in nodes(found) {
        let flow = s(&c["checkSuite"]["workflowRun"]["workflow"]["name"]);
        let name = s(&c["name"]).to_string() + s(&c["context"]);
        let name = if flow.is_empty() || flow == name {
            name
        } else {
            format!("{flow} / {name}")
        };
        let was = newest.get(&name).map(|w| w["databaseId"].as_u64());
        if was.is_none_or(|w| w < c["databaseId"].as_u64()) {
            newest.insert(name, c);
        }
    }
    let of = |c: &Value| {
        let said = ["conclusion", "state", "status"].iter();
        verdict(said.filter_map(|k| c[*k].as_str()).take(1))
    };
    let mut checks: BTreeMap<String, (Verdict, String)> = (newest.iter())
        .map(|(name, c)| {
            let url = s(&c["detailsUrl"]).to_string() + s(&c["targetUrl"]);
            (name.clone(), (of(c), url))
        })
        .collect();
    // With some missing, comparing them by name would be wrong. Together they still pass or fail.
    if found["pageInfo"]["hasNextPage"] == true {
        checks.clear();
    }
    Named {
        oid: oid.into(),
        by,
        checks,
    }
}

fn names(pr: &PrRef, line: &Line, ask: &[String]) -> Result<Vec<Named>, String> {
    let vars: Vec<(String, &String)> = (ask.iter().enumerate())
        .map(|(i, oid)| (format!("c{i}"), oid))
        .collect();
    let takes: String = (vars.iter())
        .map(|(c, _)| format!(",${c}:GitObjectID!"))
        .collect();
    let asks: String = (vars.iter())
        .map(|(c, _)| format!(" {c}:object(oid:${c}){{...N}}"))
        .collect();
    let query = format!(
        "query($o:String!,$r:String!{takes}){{repository(owner:$o,name:$r){{{asks}}}}} {NAMES}"
    );
    let mut all = vec![("o", &*pr.owner), ("r", &*pr.repo)];
    all.extend(vars.iter().map(|(c, oid)| (&**c, &***oid)));
    let found = github::graphql(&query, &all)?;
    let repo = &found["data"]["repository"];
    let mut out: Vec<Named> = vars.iter().map(|(c, _)| with_names(&repo[c])).collect();
    as_one(&mut out, line);
    Ok(out)
}

/// When the checks of one commit are too many to name, all commits are compared by their verdict alone.
pub(super) fn as_one(all: &mut [Named], line: &Line) {
    let of = |oid: &str| line.commits.iter().find(|(o, _)| o == oid).map(|c| c.1);
    let unnamed = |c: &Named| c.checks.is_empty() && of(&c.oid).is_some_and(|v| v == Verdict::Red);
    if !all.iter().any(unnamed) {
        return;
    }
    for c in all {
        let verdict = of(&c.oid).unwrap_or(Verdict::None);
        c.checks = BTreeMap::from([(String::new(), (verdict, String::new()))]);
    }
}

pub fn look(m: &Merged) -> Result<State, String> {
    let branch = format!("refs/heads/{}", m.base);
    let vars = [
        ("o", &*m.pr.owner),
        ("r", &*m.pr.repo),
        ("b", &*branch),
        ("c", &*m.commit),
    ];
    let found = github::graphql(LINE, &vars)?;
    let line = line(&found["data"]["repository"], &m.commit).ok_or("GitHub has no such commit")?;
    Ok(match first(&line) {
        First::Known(state) => state,
        First::Ask(oids) => judge(&names(&m.pr, &line, &oids)?, &m.commit),
    })
}
