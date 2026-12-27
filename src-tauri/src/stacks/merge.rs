//! Merging a stack that was made on GitHub. Its older merge calls refuse those, and the newer one always takes
//! the layers underneath too. It works in the background, so the result is asked for until it is there.

use crate::{
    github,
    own::{Plan, Way},
    pr::PrRef,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{thread, time::Duration};

/// What is asked about every layer, as a part of the question about the PR on top.
macro_rules! fields {
    () => {
        "stackEntry{position} stack{baseRefName entries(first:100){totalCount nodes{position pullRequest{number title state isDraft viewerDidAuthor headRefOid mergeStateStatus reviewDecision commits(last:1){nodes{commit{statusCheckRollup{state}}}}}}}}"
    };
}
pub(crate) use fields;

/// A layer that merges along, at the commit you confirmed.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Under {
    pub number: u64,
    pub commit: String,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

/// The branch a PR ends up in, which is not the one it names when it stands on another layer.
pub fn target(pr: &Value) -> &str {
    pr["stack"]["baseRefName"]
        .as_str()
        .unwrap_or(s(&pr["baseRefName"]))
}

/// The open layers below a PR, the lowest first.
fn below(pr: &Value) -> Result<Vec<&Value>, String> {
    let entries = &pr["stack"]["entries"];
    let all: Vec<&Value> = entries["nodes"].as_array().into_iter().flatten().collect();
    let mine = pr["stackEntry"]["position"].as_u64();
    let whole = entries["totalCount"].as_u64() == Some(all.len() as u64)
        && all.iter().all(|e| e["pullRequest"].is_object());
    let (true, Some(mine)) = (whole, mine) else {
        return Err("GitHub did not give every layer of this stack".into());
    };
    let mut under: Vec<(u64, &Value)> = all
        .iter()
        .filter_map(|e| Some((e["position"].as_u64()?, &e["pullRequest"])))
        .filter(|(at, p)| *at < mine && p["state"] == "OPEN")
        .collect();
    under.sort_by_key(|(at, _)| *at);
    Ok(under.into_iter().map(|(_, p)| p).collect())
}

/// What stops a layer, and what is only worth knowing about it.
fn state(p: &Value) -> (Vec<String>, Vec<String>) {
    let n = &p["number"];
    let (mut why, mut warn) = (Vec::new(), Vec::new());
    if p["viewerDidAuthor"] != true {
        why.push(format!("#{n} under it is not yours"));
    }
    if p["isDraft"] == true {
        why.push(format!("#{n} under it is still a draft"));
    }
    if p["mergeStateStatus"] == "DIRTY" {
        why.push(format!("#{n} under it has conflicts"));
    }
    match s(&p["reviewDecision"]) {
        "REVIEW_REQUIRED" => why.push(format!("#{n} under it needs an approval")),
        "CHANGES_REQUESTED" => why.push(format!("A reviewer asked for changes on #{n} under it")),
        _ => {}
    }
    let checks = match s(&p["commits"]["nodes"][0]["commit"]["statusCheckRollup"]["state"]) {
        "FAILURE" | "ERROR" => Some(format!("A check failed on #{n} under it")),
        "PENDING" | "EXPECTED" => Some(format!("A check is still running on #{n} under it")),
        _ => None,
    };
    // GitHub calls it clean or unstable when no check that it needs is missing.
    let free = ["CLEAN", "HAS_HOOKS", "UNSTABLE"].contains(&s(&p["mergeStateStatus"]));
    if free { &mut warn } else { &mut why }.extend(checks);
    (why, warn)
}

/// The plan for a PR in a stack. `alone` is the plan it would have by itself, `rules` those of the branch the stack goes into.
pub fn plan(pr: &Value, rules: &Value, mut alone: Plan) -> Result<Plan, String> {
    // Leaving a queue is the same for a layer, and a closed one, a draft or a conflict is said already.
    let stuck = ["DIRTY", "UNKNOWN"].contains(&s(&pr["mergeStateStatus"]))
        || pr["state"] != "OPEN"
        || pr["isDraft"] == true
        || alone.methods.is_empty();
    if alone.way == Way::Stop || stuck {
        return Ok(alone);
    }
    let mut why = Vec::new();
    if matches!(alone.way, Way::No | Way::Auto) {
        // GitHub may say "blocked" only because of the layers below. It looks at the rules again when it merges.
        let (vague, real): (Vec<_>, Vec<_>) = std::mem::take(&mut alone.why)
            .into_iter()
            .partition(|w| w.starts_with("It is behind") || w.starts_with("A rule of"));
        if real.is_empty() {
            alone.warn.extend(vague);
        } else {
            why.extend(real);
        }
    }
    for p in below(pr)? {
        let (stops, warns) = state(p);
        why.extend(stops);
        alone.warn.push(format!(
            "This also merges #{} {}",
            p["number"],
            s(&p["title"])
        ));
        alone.warn.extend(warns);
        alone.under.push(Under {
            number: p["number"].as_u64().unwrap_or_default(),
            commit: s(&p["headRefOid"]).into(),
        });
    }
    // The PR itself only knows of a queue on the branch it names, which is the layer below.
    let queue = rules.as_array().into_iter().flatten();
    if let Some(rule) = queue.into_iter().find(|r| r["type"] == "merge_queue") {
        let by = rule["parameters"]["merge_method"].as_str();
        alone.methods = vec![by.unwrap_or("MERGE").to_uppercase()];
        alone.way = Way::Queue;
    } else if pr["isMergeQueueEnabled"] == true {
        alone.way = Way::Queue;
    } else {
        alone.way = Way::Direct;
    }
    if !why.is_empty() {
        alone.way = Way::No;
        alone.why = why;
    }
    Ok(alone)
}

fn body(way: Way, method: &str, commit: &str) -> Value {
    if way == Way::Queue {
        json!({ "sha": commit, "merge_action": "merge_queue" })
    } else {
        json!({ "sha": commit, "merge_action": "direct_merge", "merge_method": method.to_lowercase() })
    }
}

const VERSION: &str = "X-GitHub-Api-Version: 2026-03-10";
/// Seconds between one look at the result and the next, about a minute together.
const WAITS: [u64; 9] = [1, 2, 3, 5, 5, 10, 10, 10, 15];

/// Follows a merge until GitHub says how it ended.
fn follow(
    first: &Value,
    mut again: impl FnMut(&str, u64) -> Result<Value, String>,
) -> Result<(), String> {
    let id = s(&first["details"]["uuid"]).to_string();
    let mut now = first.clone();
    let mut waits = WAITS.iter();
    loop {
        match s(&now["status"]) {
            "merged" | "enqueued" => return Ok(()),
            "pending" => {}
            _ => {
                let why = now["details"]["message"].as_str();
                return Err(format!(
                    "GitHub did not merge the stack. {}",
                    why.unwrap_or("It gave no reason.")
                ));
            }
        }
        // It becomes a part of an address.
        if id.is_empty() || !id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') {
            return Err("GitHub took the merge, but Sift cannot follow it. Look on GitHub.".into());
        }
        let Some(wait) = waits.next() else {
            return Err("GitHub is still merging the stack. Sync in a minute to see it.".into());
        };
        // The merge goes on without Sift, so one answer that does not come is no reason to stop.
        if let Ok(next) = again(&id, *wait) {
            now = next;
        }
    }
}

pub fn merge(pr: &PrRef, way: Way, method: &str, commit: &str) -> Result<(), String> {
    let url = format!(
        "repos/{}/{}/pulls/{}/merge-async",
        pr.owner, pr.repo, pr.number
    );
    let sent = github::answer(
        &[
            "api", &url, "--method", "PUT", "-H", VERSION, "--input", "-",
        ],
        &body(way, method, commit),
    );
    let read = |text: String| serde_json::from_str::<Value>(&text).map_err(|e| e.to_string());
    let first = match sent {
        Err(e) if e.contains("HTTP 409") => {
            return Err("GitHub is already merging this stack. Sync in a minute to see it.".into());
        }
        other => read(other?)?,
    };
    follow(&first, |id, wait| {
        thread::sleep(Duration::from_secs(wait));
        read(github::gh(&["api", &format!("{url}/{id}"), "-H", VERSION])?)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn layer(at: u64, number: u64, over: Value) -> Value {
        let mut p = json!({ "number": number, "title": format!("Part {number}"), "state": "OPEN", "isDraft": false,
            "viewerDidAuthor": true, "headRefOid": number.to_string().repeat(40), "mergeStateStatus": "CLEAN",
            "reviewDecision": "APPROVED", "commits": { "nodes": [{ "commit": { "statusCheckRollup": { "state": "SUCCESS" } } }] } });
        for (k, v) in over.as_object().unwrap() {
            p[k] = v.clone();
        }
        json!({ "position": at, "pullRequest": p })
    }
    /// The PR at `at` in a stack of these layers.
    fn stack(at: u64, layers: Vec<Value>) -> Value {
        json!({ "state": "OPEN", "isDraft": false, "mergeStateStatus": "CLEAN", "baseRefName": "part-2",
            "stackEntry": { "position": at },
            "stack": { "baseRefName": "main", "entries": { "totalCount": layers.len(), "nodes": layers } } })
    }
    fn alone(way: Way, why: &[&str]) -> Plan {
        Plan {
            way,
            methods: vec!["SQUASH".into()],
            why: why.iter().map(|w| w.to_string()).collect(),
            warn: vec![],
            base: "main".into(),
            passed: 0,
            failed: vec![],
            running: vec![],
            approved: vec![],
            under: vec![],
        }
    }
    fn of(pr: &Value) -> Plan {
        plan(pr, &json!([]), alone(Way::Direct, &[])).unwrap()
    }
    fn three(over: Value) -> Value {
        let layers = vec![
            layer(3, 3, json!({})),
            layer(2, 2, json!({})),
            layer(1, 1, over),
        ];
        stack(3, layers)
    }

    #[test]
    fn takes_every_open_layer_underneath_and_says_so() {
        let p = of(&three(json!({})));
        assert_eq!(p.way, Way::Direct);
        assert_eq!(
            p.warn,
            ["This also merges #1 Part 1", "This also merges #2 Part 2"]
        );
        let numbers: Vec<u64> = p.under.iter().map(|u| u.number).collect();
        assert_eq!(numbers, [1, 2]);
        let p = of(&three(json!({ "state": "MERGED" })));
        assert_eq!(p.under.len(), 1, "a merged layer is done");
        let middle = stack(
            2,
            vec![
                layer(1, 1, json!({})),
                layer(2, 2, json!({})),
                layer(3, 3, json!({})),
            ],
        );
        assert_eq!(of(&middle).under.len(), 1, "the ones above stay open");
        assert_eq!(target(&middle), "main");
    }

    #[test]
    fn a_layer_that_is_not_yours_or_not_ready_stops_all() {
        for (over, why) in [
            (json!({ "viewerDidAuthor": false }), "not yours"),
            (json!({ "isDraft": true }), "still a draft"),
            (json!({ "mergeStateStatus": "DIRTY" }), "conflicts"),
            (
                json!({ "reviewDecision": "REVIEW_REQUIRED" }),
                "needs an approval",
            ),
            (
                json!({ "reviewDecision": "CHANGES_REQUESTED" }),
                "asked for changes",
            ),
        ] {
            let p = of(&three(over));
            assert_eq!(p.way, Way::No);
            assert!(p.why[0].contains(why), "{:?}", p.why);
        }
        let mut cut = three(json!({}));
        cut["stack"]["entries"]["totalCount"] = 120.into();
        assert!(plan(&cut, &json!([]), alone(Way::Direct, &[])).is_err());
    }

    #[test]
    fn a_check_that_nothing_needs_is_only_worth_knowing() {
        let failed =
            json!({ "nodes": [{ "commit": { "statusCheckRollup": { "state": "FAILURE" } } }] });
        let p = of(&three(
            json!({ "mergeStateStatus": "UNSTABLE", "commits": failed }),
        ));
        assert_eq!((p.way, p.warn.len()), (Way::Direct, 3));
        let p = of(&three(
            json!({ "mergeStateStatus": "BLOCKED", "commits": failed }),
        ));
        assert_eq!(p.way, Way::No);
    }

    #[test]
    fn never_waits_by_itself_and_keeps_what_was_already_decided() {
        let pr = three(json!({}));
        let with = |way, why: &[&str]| plan(&pr, &json!([]), alone(way, why)).unwrap();
        assert_eq!(with(Way::Auto, &["1 open thread"]).way, Way::No);
        let vague = with(Way::No, &["A rule of the repository blocks it"]);
        assert_eq!((vague.way, vague.why.len()), (Way::Direct, 0));
        assert!(vague.warn[0].contains("A rule of"));
        assert_eq!(with(Way::Stop, &[]).way, Way::Stop);
        let mut draft = pr.clone();
        draft["isDraft"] = true.into();
        let p = plan(&draft, &json!([]), alone(Way::No, &["It is still a draft"])).unwrap();
        assert_eq!(p.way, Way::No);
    }

    #[test]
    fn a_queue_on_the_last_branch_counts_for_every_layer() {
        let rules = json!([{ "type": "merge_queue", "parameters": { "merge_method": "REBASE" } }]);
        let p = plan(&three(json!({})), &rules, alone(Way::Direct, &[])).unwrap();
        assert_eq!((p.way, p.methods), (Way::Queue, vec!["REBASE".to_string()]));
    }

    #[test]
    fn sends_the_commit_on_screen_and_never_goes_past_a_rule() {
        let direct =
            json!({ "sha": "abc", "merge_action": "direct_merge", "merge_method": "squash" });
        assert_eq!(body(Way::Direct, "SQUASH", "abc"), direct);
        let queue = json!({ "sha": "abc", "merge_action": "merge_queue" });
        assert_eq!(body(Way::Queue, "SQUASH", "abc"), queue);
    }

    #[test]
    fn follows_a_merge_to_its_end() {
        let pending = json!({ "status": "pending", "details": { "uuid": "630b9d5e-3f2a" } });
        let run = |first: &Value, answers: Vec<Result<Value, String>>| {
            let mut answers = answers.into_iter();
            follow(first, |id, _| {
                assert_eq!(id, "630b9d5e-3f2a");
                answers.next().unwrap_or(Ok(pending.clone()))
            })
        };
        let merged = json!({ "status": "merged" });
        assert_eq!(run(&merged, vec![]), Ok(()));
        assert_eq!(run(&json!({ "status": "enqueued" }), vec![]), Ok(()));
        let answers = vec![Ok(pending.clone()), Err("offline".into()), Ok(merged)];
        assert_eq!(run(&pending, answers), Ok(()));
        let failed =
            json!({ "status": "failed", "details": { "message": "Part 1 needs a review." } });
        assert!(
            run(&pending, vec![Ok(failed)])
                .unwrap_err()
                .contains("needs a review")
        );
        assert!(run(&pending, vec![]).unwrap_err().contains("still merging"));
        let odd = json!({ "status": "pending", "details": { "uuid": "../../x" } });
        assert!(run(&odd, vec![]).unwrap_err().contains("cannot follow"));
    }
}
