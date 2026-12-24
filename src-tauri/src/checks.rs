//! The checks of a PR, their logs, and running the failed ones again.

use crate::{github, pr::PrRef};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::{BTreeMap, BTreeSet};

const LOOK: &str = "query($o:String!,$r:String!,$n:Int!,$a:String){repository(owner:$o,name:$r){pullRequest(number:$n){commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100,after:$a){pageInfo{hasNextPage endCursor} nodes{... on CheckRun{databaseId name status conclusion startedAt completedAt detailsUrl title isRequired(pullRequestNumber:$n) checkSuite{app{slug} workflowRun{databaseId event workflow{name}}}} ... on StatusContext{context state description targetUrl isRequired(pullRequestNumber:$n)}}}}}}}}}}";
/// A log can be far longer than anyone reads, and what failed is near its end.
const LONGEST: usize = 4_000_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Failed,
    /// Someone has to approve it before it runs or passes.
    Waiting,
    Cancelled,
    Running,
    Passed,
    Skipped,
}

#[derive(Debug, Serialize)]
pub struct Check {
    pub name: String,
    pub workflow: String,
    pub state: State,
    pub required: bool,
    /// The job in GitHub Actions, which has a log. Other tools only have a page.
    pub job: Option<u64>,
    pub run: Option<u64>,
    pub started: String,
    pub ended: String,
    /// What the tool says about it in a few words.
    pub note: String,
    pub url: String,
}

#[derive(Debug, Serialize)]
pub struct Checks {
    pub all: Vec<Check>,
    /// Results of an earlier run of the same check, left out because a newer one counts.
    pub older: usize,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn state(c: &Value) -> State {
    let said = c["conclusion"].as_str().or(c["state"].as_str());
    if said == Some("ACTION_REQUIRED") || (said.is_none() && c["status"] == "WAITING") {
        return State::Waiting;
    }
    match said {
        None | Some("PENDING" | "EXPECTED") => State::Running,
        Some("SUCCESS" | "NEUTRAL") => State::Passed,
        Some("SKIPPED") => State::Skipped,
        Some("CANCELLED" | "STALE") => State::Cancelled,
        Some(_) => State::Failed,
    }
}

fn sort_out(nodes: &[Value]) -> Checks {
    let mut newest: BTreeMap<(String, String, String), Check> = BTreeMap::new();
    let mut older = 0;
    for c in nodes {
        let flow = &c["checkSuite"]["workflowRun"];
        let actions = c["checkSuite"]["app"]["slug"] == "github-actions";
        let check = Check {
            name: c["name"]
                .as_str()
                .or(c["context"].as_str())
                .unwrap_or("?")
                .into(),
            workflow: s(&flow["workflow"]["name"]).into(),
            state: state(c),
            required: c["isRequired"] == true,
            job: c["databaseId"].as_u64().filter(|_| actions),
            run: flow["databaseId"].as_u64().filter(|_| actions),
            started: s(&c["startedAt"]).into(),
            ended: s(&c["completedAt"]).into(),
            note: c["title"]
                .as_str()
                .or(c["description"].as_str())
                .unwrap_or_default()
                .into(),
            url: c["detailsUrl"]
                .as_str()
                .or(c["targetUrl"].as_str())
                .unwrap_or_default()
                .into(),
        };
        let app = s(&c["checkSuite"]["app"]["slug"]);
        let whose = format!("{app} {} {}", check.workflow, s(&flow["event"]));
        // Two jobs of one run may share a name, and then both count.
        let twin = newest
            .keys()
            .filter(|(w, n, _)| *w == whose && *n == check.name)
            .cloned()
            .collect::<Vec<_>>();
        let mut keep = true;
        for k in twin {
            let was = &newest[&k];
            if was.run == check.run {
                continue;
            }
            older += 1;
            if was.run < check.run {
                newest.remove(&k);
            } else {
                keep = false;
            }
        }
        if keep {
            let id = format!("{:020}", c["databaseId"].as_u64().unwrap_or_default());
            newest.insert((whose, check.name.clone(), id), check);
        }
    }
    let mut all: Vec<Check> = newest.into_values().collect();
    // One failure often causes the ones after it, so the first to end leads.
    let place = |c: &Check| {
        let ended = if c.state == State::Failed {
            c.ended.clone()
        } else {
            String::new()
        };
        (
            c.state,
            c.state == State::Failed && ended.is_empty(),
            ended,
            c.name.clone(),
        )
    };
    all.sort_by_key(place);
    Checks { all, older }
}

pub fn look(pr: &PrRef) -> Result<Checks, String> {
    let n = pr.number.to_string();
    let (mut nodes, mut after) = (Vec::new(), None::<String>);
    loop {
        let mut vars = vec![("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
        if let Some(a) = &after {
            vars.push(("a", a));
        }
        let page = github::graphql(LOOK, &vars)?;
        let found = &page["data"]["repository"]["pullRequest"]["commits"]["nodes"][0]["commit"]["statusCheckRollup"]
            ["contexts"];
        nodes.extend(found["nodes"].as_array().cloned().unwrap_or_default());
        after = found["pageInfo"]["endCursor"].as_str().map(str::to_string);
        if found["pageInfo"]["hasNextPage"] != true || after.is_none() {
            return Ok(sort_out(&nodes));
        }
    }
}

/// Removes the codes that colour text in a terminal.
fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '\u{1b}' if chars.peek() == Some(&'[') => {
                chars.next();
                for c in chars.by_ref() {
                    if ('@'..='~').contains(&c) {
                        break;
                    }
                }
            }
            '\n' | '\t' => out.push(c),
            c if c.is_control() || c == '\u{feff}' => {}
            c => out.push(c),
        }
    }
    out
}

fn tail(text: &str) -> &str {
    let from = text.len().saturating_sub(LONGEST);
    if from == 0 {
        return text;
    }
    // A newline is one byte, so this never lands inside a letter.
    let next = text.as_bytes()[from..].iter().position(|b| *b == b'\n');
    next.map_or("", |i| &text[from + i + 1..])
}

/// The log of one job, with its steps so that the failed one can be found.
pub fn log(pr: &PrRef, job: u64) -> Result<Value, String> {
    let url = format!("repos/{}/{}/actions/jobs/{job}", pr.owner, pr.repo);
    let about: Value =
        serde_json::from_str(&github::gh(&["api", &url])?).map_err(|e| e.to_string())?;
    if about["status"] != "completed" {
        return Err("GitHub gives the log once the job has ended".into());
    }
    let steps: Vec<Value> = about["steps"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|s| {
            json!({ "name": s["name"], "failed": s["conclusion"] == "failure", "from": s["started_at"], "to": s["completed_at"] })
        })
        .collect();
    let text = github::gh(&["api", "--allow-escape-sequences", &format!("{url}/logs")])?;
    if text.trim_start_matches('\u{feff}').starts_with("<?xml") {
        return Err("GitHub no longer has this log".into());
    }
    let end = tail(&text);
    Ok(json!({ "text": plain(end), "cut": end.len() < text.len(), "steps": steps }))
}

/// The workflow runs that hold a failed job. A run that is still going cannot be started again.
fn failed_runs(checks: &Checks) -> Result<BTreeSet<u64>, String> {
    let bad = |c: &&Check| matches!(c.state, State::Failed | State::Cancelled);
    let runs: BTreeSet<u64> = checks
        .all
        .iter()
        .filter(bad)
        .filter_map(|c| c.run)
        .collect();
    if runs.is_empty() {
        return Err("Nothing failed that GitHub Actions can run again".into());
    }
    let busy: BTreeSet<u64> = checks
        .all
        .iter()
        .filter(|c| c.state == State::Running)
        .filter_map(|c| c.run)
        .collect();
    let free: BTreeSet<u64> = runs.difference(&busy).copied().collect();
    if free.is_empty() {
        return Err("The run is still going. Try again when it has ended.".into());
    }
    Ok(free)
}

pub fn rerun(pr: &PrRef) -> Result<(), String> {
    let mut failed = Vec::new();
    for run in failed_runs(&look(pr)?)? {
        let url = format!(
            "repos/{}/{}/actions/runs/{run}/rerun-failed-jobs",
            pr.owner, pr.repo
        );
        if let Err(e) = github::gh(&["api", &url, "--method", "POST", "--silent"]) {
            failed.push(e);
        }
    }
    if failed.is_empty() {
        Ok(())
    } else {
        Err(failed.join(". "))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn job(id: u64, run: u64, name: &str, conclusion: Option<&str>) -> Value {
        json!({ "databaseId": id, "name": name, "conclusion": conclusion, "checkSuite": { "app": { "slug": "github-actions" }, "workflowRun": { "databaseId": run, "event": "pull_request", "workflow": { "name": "CI" } } } })
    }

    fn names(c: &Checks) -> Vec<(&str, State)> {
        c.all.iter().map(|c| (&*c.name, c.state)).collect()
    }

    #[test]
    fn failed_comes_first_and_a_newer_run_replaces_an_older_one() {
        let c = sort_out(&[
            job(1, 10, "unit", Some("CANCELLED")),
            job(2, 11, "unit", Some("SUCCESS")),
            job(3, 11, "build", Some("TIMED_OUT")),
            job(4, 11, "e2e", None),
            json!({ "context": "plan", "state": "FAILURE", "description": "1 failed", "targetUrl": "https://x" }),
        ]);
        assert_eq!(
            names(&c),
            [
                ("build", State::Failed),
                ("plan", State::Failed),
                ("e2e", State::Running),
                ("unit", State::Passed)
            ]
        );
        assert_eq!(c.older, 1);
        assert_eq!((c.all[1].job, &*c.all[1].note), (None, "1 failed"));
    }

    #[test]
    fn the_first_failure_leads() {
        let ended = |id, name, at: &str| {
            let mut j = job(id, 1, name, Some("FAILURE"));
            j["completedAt"] = at.into();
            j
        };
        let c = sort_out(&[
            json!({ "context": "all", "state": "FAILURE" }),
            ended(1, "a-summary", "2026-01-01T00:02:00Z"),
            ended(2, "compile", "2026-01-01T00:01:00Z"),
        ]);
        let order: Vec<&str> = c.all.iter().map(|c| &*c.name).collect();
        assert_eq!(order, ["compile", "a-summary", "all"]);
    }

    #[test]
    fn the_order_from_github_does_not_matter_and_twins_in_one_run_stay() {
        let c = sort_out(&[
            job(9, 11, "unit", Some("SUCCESS")),
            job(1, 10, "unit", Some("FAILURE")),
        ]);
        assert_eq!(names(&c), [("unit", State::Passed)]);
        let c = sort_out(&[
            job(1, 10, "unit", Some("FAILURE")),
            job(2, 10, "unit", Some("SUCCESS")),
        ]);
        assert_eq!((c.all.len(), c.older), (2, 0));
    }

    #[test]
    fn waiting_for_approval_is_not_a_failure() {
        let mut deploy = job(1, 1, "deploy", None);
        deploy["status"] = "WAITING".into();
        let c = sort_out(&[deploy, job(2, 1, "gate", Some("ACTION_REQUIRED"))]);
        assert!(c.all.iter().all(|c| c.state == State::Waiting));
        assert!(failed_runs(&c).is_err());
    }

    #[test]
    fn runs_again_each_failed_run_once() {
        let two = sort_out(&[
            job(1, 10, "a", Some("FAILURE")),
            job(2, 10, "b", Some("FAILURE")),
            job(3, 12, "c", Some("SUCCESS")),
        ]);
        assert_eq!(failed_runs(&two).unwrap(), [10].into());
        let going = sort_out(&[job(1, 10, "a", Some("FAILURE")), job(2, 10, "b", None)]);
        assert!(failed_runs(&going).unwrap_err().contains("still going"));
        assert!(failed_runs(&sort_out(&[job(1, 1, "a", Some("SUCCESS"))])).is_err());
        let other = json!({ "context": "plan", "state": "FAILURE" });
        assert!(failed_runs(&sort_out(&[other])).is_err());
    }

    #[test]
    fn colours_and_control_letters_go() {
        assert_eq!(
            plain("\u{feff}\u{1b}[36;1mrun\u{1b}[0m\tok\r\n\u{7}é\u{1b}"),
            "run\tok\né"
        );
    }

    #[test]
    fn a_long_log_keeps_its_end_from_a_whole_line() {
        let text = format!("{}\nlast é", "é".repeat(LONGEST));
        assert_eq!(tail(&text), "last é");
        assert_eq!(tail("a\nb"), "a\nb");
    }

    /// `SIFT_PR=owner/repo/1 cargo test read_real_checks -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn read_real_checks() {
        let pr = std::env::var("SIFT_PR").unwrap();
        let pr = PrRef::parse(&format!("sift://pr/{pr}")).unwrap();
        let c = look(&pr).unwrap();
        println!("{} older; runs {:?}", c.older, failed_runs(&c));
        for x in &c.all {
            println!(
                "{:?} {} | {} | {:?} {}",
                x.state, x.workflow, x.name, x.job, x.note
            );
        }
        if let Some(id) = c
            .all
            .iter()
            .filter(|c| c.state == State::Failed)
            .find_map(|c| c.job)
        {
            let l = log(&pr, id).unwrap();
            println!("{} letters, {}", s(&l["text"]).len(), l["steps"]);
            if let Ok(to) = std::env::var("SIFT_OUT") {
                std::fs::write(to, l.to_string()).unwrap();
            }
        }
    }
}
