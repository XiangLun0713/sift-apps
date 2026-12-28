//! Decides when one of your own PRs needs you, by comparing it with the last check.

use crate::{checks, config::Config, github, pr::PrRef, repos, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{BTreeMap, HashSet},
    sync::Mutex,
};

const PR: &str = "fragment F on PullRequest{id repository{name owner{login}} number title isDraft updatedAt baseRefName headRefName headRefOid mergeStateStatus isInMergeQueue autoMergeRequest{enabledAt} reviewDecision commits(last:1){nodes{commit{statusCheckRollup{state}}}} comments(last:30){nodes{author{__typename login} bodyText createdAt}} reviews(last:30){nodes{author{__typename login} state bodyText submittedAt}}}";

/// What was said on the lines. GitHub counts it many times over, so it is asked only for a PR that changed.
const LINES: &str = "reviewThreads(last:100){nodes{comments(last:5){nodes{author{__typename login} bodyText createdAt}}}}";

const KEY: &str = "alerts";

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
struct Seen {
    /// Time of the newest comment or review by someone else.
    said: String,
    /// The commit whose failed CI was already told.
    failed: Option<String>,
    /// The commit already told to be ready to merge.
    ready: Option<String>,
    /// How the PR was when what was said on its lines was last asked.
    #[serde(default)]
    changed: String,
}

#[derive(Default, Serialize, Deserialize)]
struct Memory {
    /// The newest change anywhere at the last check. What a PR said before it is not news.
    newest: String,
    prs: BTreeMap<String, Seen>,
}

#[derive(Debug, PartialEq)]
pub struct Alert {
    pub pr: PrRef,
    pub title: String,
    pub subtitle: String,
    pub body: String,
    /// Its CI has just failed.
    ci: bool,
}

impl Alert {
    fn name_failed(&mut self, checks: &checks::Checks) {
        let all: Vec<&str> = (checks.all.iter())
            .filter(|c| c.state == checks::State::Failed)
            .map(|c| &*c.name)
            .collect();
        let more = all.len().saturating_sub(3);
        let mut names = all[..all.len() - more].join(", ");
        if more > 0 {
            names.push_str(&format!(" and {more} more"));
        }
        if !names.is_empty() {
            let gap = if self.body.is_empty() { "" } else { "\n" };
            self.body.push_str(&format!("{gap}Failed: {names}"));
        }
    }
}

pub struct Said<'a> {
    pub at: &'a str,
    pub who: &'a str,
    pub text: &'a str,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

pub fn said<'a>(v: &'a Value, time: &str) -> Said<'a> {
    Said {
        at: s(&v[time]),
        who: v["author"]["login"].as_str().unwrap_or("Someone"),
        text: s(&v["bodyText"]),
    }
}

pub fn is_bot(v: &Value) -> bool {
    v["author"]["__typename"] == "Bot"
}

/// A comment on a line gives its PR a new time, and also a new review.
fn changed(pr: &Value) -> String {
    let review = nodes(&pr["reviews"])
        .map(|r| s(&r["submittedAt"]))
        .max()
        .unwrap_or_default();
    format!("{} {review}", s(&pr["updatedAt"]))
}

/// One line that fits an alert.
pub fn quote(said: &Said) -> String {
    const LIMIT: usize = 160;
    let text = said.text.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut short: String = text.chars().take(LIMIT).collect();
    if text.chars().count() > LIMIT {
        short.push('…');
    }
    if short.is_empty() {
        said.who.into()
    } else {
        format!("{}: {short}", said.who)
    }
}

/// What is new on one PR, the most important first, with a line of detail for each.
fn news(was: &Seen, pr: &Value, me: &str, on_parent: bool) -> (Seen, Vec<(String, String)>) {
    let mut now = Seen {
        changed: changed(pr),
        ..was.clone()
    };
    let mut out = Vec::new();
    let new = |x: &Said| x.at > was.said.as_str() && x.who != me;

    let reviews: Vec<&Value> = nodes(&pr["reviews"]).collect();
    let blocks: Vec<Said> = (reviews.iter())
        .filter(|r| r["state"] == "CHANGES_REQUESTED")
        .map(|r| said(r, "submittedAt"))
        .filter(new)
        .collect();
    let mut comments: Vec<Said> = nodes(&pr["comments"])
        .chain(nodes(&pr["reviewThreads"]).flat_map(|t| nodes(&t["comments"])))
        .filter(|c| !is_bot(c))
        .map(|c| said(c, "createdAt"))
        .chain(
            (reviews.iter())
                .filter(|r| !is_bot(r) && r["state"] != "CHANGES_REQUESTED")
                .map(|r| said(r, "submittedAt"))
                .filter(|r| !r.text.is_empty()),
        )
        .filter(new)
        .collect();
    comments.sort_by_key(|c| c.at);

    for x in blocks.iter().chain(&comments) {
        if x.at > now.said.as_str() {
            now.said = x.at.into();
        }
    }
    if let Some(last) = blocks.last() {
        out.push(("changes requested".into(), quote(last)));
    } else if let Some(last) = comments.last() {
        let what = match comments.len() {
            1 => "new comment".into(),
            n => format!("{n} new comments"),
        };
        out.push((what, quote(last)));
    }

    let commit = pr["headRefOid"].as_str().map(str::to_string);
    let draft = pr["isDraft"] == true;
    let checks = &pr["commits"]["nodes"][0]["commit"]["statusCheckRollup"]["state"];
    if !matches!(s(checks), "FAILURE" | "ERROR") {
        now.failed = None;
    } else if !draft && now.failed != commit {
        now.failed = commit.clone();
        out.push((FAILED.into(), String::new()));
    }

    // Without a rule that asks for approval, GitHub calls a PR mergeable as soon as it is opened.
    let approved = match pr["reviewDecision"].as_str() {
        Some(d) => d == "APPROVED",
        None => reviews.iter().any(|r| r["state"] == "APPROVED"),
    };
    let mergeable = matches!(s(&pr["mergeStateStatus"]), "CLEAN" | "HAS_HOOKS");
    let merging = pr["isInMergeQueue"] == true || !pr["autoMergeRequest"].is_null();
    // GitHub's answer is "unknown" for a while each time the base moves, so a commit is told only once.
    if mergeable && approved && !draft && !merging && !on_parent && now.ready != commit {
        now.ready = commit;
        out.push(("ready to merge".into(), String::new()));
    }
    (now, out)
}

fn repo(pr: &Value) -> String {
    let r = &pr["repository"];
    format!("{}/{}", s(&r["owner"]["login"]), s(&r["name"]))
}

fn name(pr: &Value) -> String {
    format!("{}#{}", repo(pr), pr["number"])
}

const FAILED: &str = "CI failed";

/// The first check only remembers how things are, so it does not send an alert for everything at once. Without `ci`,
/// checks that failed are remembered and not told.
fn compare(memory: Option<Memory>, me: &str, prs: &[Value], ci: bool) -> (Memory, Vec<Alert>) {
    let first = memory.is_none();
    let mut memory = memory.unwrap_or_default();
    let before = memory.newest.clone();
    let heads: HashSet<(String, &str)> = prs
        .iter()
        .map(|p| (repo(p), s(&p["headRefName"])))
        .collect();
    let mut alerts = Vec::new();
    for pr in prs {
        let known = memory.prs.get(&name(pr)).cloned().unwrap_or_else(|| Seen {
            said: before.clone(),
            ..Seen::default()
        });
        let base = (repo(pr), s(&pr["baseRefName"]));
        let (now, mut new) = news(&known, pr, me, heads.contains(&base));
        new.retain(|(what, _)| ci || what != FAILED);
        memory.prs.insert(name(pr), now);
        if s(&pr["updatedAt"]) > memory.newest.as_str() {
            memory.newest = s(&pr["updatedAt"]).into();
        }
        let Some(((what, detail), rest)) = new.split_first() else {
            continue;
        };
        if first {
            continue;
        }
        let also = rest.iter().map(|(w, _)| format!("Also: {w}"));
        alerts.push(Alert {
            pr: PrRef {
                owner: s(&pr["repository"]["owner"]["login"]).into(),
                repo: s(&pr["repository"]["name"]).into(),
                number: pr["number"].as_u64().unwrap_or_default(),
            },
            title: format!("#{}: {what}", pr["number"]),
            subtitle: s(&pr["title"]).into(),
            ci: new.iter().any(|(w, _)| w == FAILED),
            body: std::iter::once(detail.clone())
                .filter(|d| !d.is_empty())
                .chain(also)
                .collect::<Vec<_>>()
                .join("\n"),
        });
    }
    (memory, alerts)
}

/// Adds what was said on the lines of each PR that changed since the last check. The others have nothing new there.
fn add_lines(
    memory: Option<&Memory>,
    prs: &mut [Value],
    ask: impl Fn(&[String]) -> Result<Value, String>,
) -> Result<(), String> {
    let seen = |pr: &Value| memory.and_then(|m| m.prs.get(&name(pr)));
    let mut wanted: BTreeMap<String, &mut Value> = (prs.iter_mut())
        .filter(|pr| seen(pr).is_none_or(|was| was.changed != changed(pr)))
        .map(|pr| (s(&pr["id"]).to_string(), pr))
        .collect();
    let ids: Vec<String> = wanted.keys().cloned().collect();
    // GitHub takes a hundred in one question at most, and answers fewer sooner.
    for some in ids.chunks(30) {
        let mut found = ask(some)?;
        let Some(all) = found.as_array_mut() else {
            return Err("GitHub did not say what was said on the lines".into());
        };
        for one in all {
            if let Some(pr) = wanted.get_mut(s(&one["id"])) {
                pr["reviewThreads"] = one["reviewThreads"].take();
            }
        }
    }
    Ok(())
}

fn lines(ids: &[String]) -> Result<Value, String> {
    github::by_id(ids, &format!("... on PullRequest{{id {LINES}}}"))
}

/// Asks GitHub about your open PRs and says which of them need you since the last check.
pub fn check(store: &Store, config: &Config) -> Result<Vec<Alert>, String> {
    // "Check now" can run beside the timer, and both would send the same alerts.
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let (me, mut prs) = repos::search(config, "is:pr is:open archived:false author:@me", PR)?;
    let memory: Option<Memory> = store.get(KEY).and_then(|m| serde_json::from_str(&m).ok());
    add_lines(memory.as_ref(), &mut prs, lines)?;
    let ci = config.hear.tells_failed();
    let (memory, mut alerts) = compare(memory, &me, &prs, ci);
    let text = serde_json::to_string(&memory).map_err(|e| e.to_string())?;
    store.put(KEY, &text)?;
    for a in alerts.iter_mut().filter(|a| a.ci) {
        // The alert is still worth sending without the names.
        if let Ok(found) = checks::look(&a.pr) {
            a.name_failed(&found);
        }
    }
    Ok(alerts)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn pr(n: u64, over: Value) -> Value {
        let mut pr = json!({
            "repository": { "name": "web", "owner": { "login": "acme" } }, "number": n, "title": "Add a page",
            "isDraft": false, "updatedAt": "2026-01-02T00:00:00Z", "baseRefName": "main", "headRefName": format!("b{n}"),
            "headRefOid": "one", "mergeStateStatus": "BLOCKED", "isInMergeQueue": false, "autoMergeRequest": null,
            "reviewDecision": "REVIEW_REQUIRED",
            "commits": { "nodes": [{ "commit": { "statusCheckRollup": { "state": "SUCCESS" } } }] },
            "comments": { "nodes": [] }, "reviews": { "nodes": [] }, "reviewThreads": { "nodes": [] },
        });
        for (k, v) in over.as_object().unwrap() {
            pr[k] = v.clone();
        }
        pr
    }

    fn by(who: &str, kind: &str, text: &str, day: u32) -> Value {
        let at = format!("2026-01-{day:02}T00:00:00Z");
        json!({ "author": { "__typename": kind, "login": who }, "bodyText": text, "createdAt": at, "submittedAt": at, "state": "COMMENTED" })
    }

    fn ci(state: &str) -> Value {
        json!({ "nodes": [{ "commit": { "statusCheckRollup": { "state": state } } }] })
    }

    /// Goes through the checks in order and gives the titles each one sent.
    fn titles(checks: &[Vec<Value>]) -> Vec<Vec<String>> {
        let mut memory = None;
        checks
            .iter()
            .map(|prs| {
                let (now, alerts) = compare(memory.take(), "me", prs, true);
                // Through JSON, as between two starts of the app.
                memory = serde_json::from_str(&serde_json::to_string(&now).unwrap()).ok();
                alerts.into_iter().map(|a| a.title).collect()
            })
            .collect()
    }

    const NONE: [&str; 0] = [];

    #[test]
    fn the_first_check_is_silent() {
        let old = json!({ "comments": { "nodes": [by("lee", "User", "Hi", 1)] }, "commits": ci("FAILURE") });
        assert_eq!(
            titles(&[vec![pr(1, old.clone())], vec![pr(1, old)]]),
            [NONE, NONE]
        );
    }

    #[test]
    fn a_comment_is_told_once_and_never_a_bots_or_your_own() {
        let with = |c: Vec<Value>| vec![pr(1, json!({ "comments": { "nodes": c } }))];
        let (bot, own) = (by("ci", "Bot", "Done", 3), by("me", "User", "Ok", 4));
        let (a, b, c) = (
            by("lee", "User", "Hi", 5),
            by("lee", "User", "And", 6),
            by("kim", "User", "?", 7),
        );
        assert_eq!(
            titles(&[
                with(vec![]),
                with(vec![bot, own]),
                with(vec![a.clone()]),
                with(vec![a.clone()]),
                with(vec![a, b, c]),
            ]),
            [
                vec![],
                vec![],
                vec!["#1: new comment"],
                vec![],
                vec!["#1: 2 new comments"]
            ]
        );
    }

    #[test]
    fn a_reply_in_a_thread_counts() {
        let thread = |c: Vec<Value>| json!({ "reviewThreads": { "nodes": [{ "comments": { "nodes": c } }] } });
        let (a, b) = (by("me", "User", "Why?", 3), by("lee", "User", "Because", 4));
        assert_eq!(
            titles(&[
                vec![pr(1, thread(vec![a.clone()]))],
                vec![pr(1, thread(vec![a, b]))]
            ]),
            [vec![], vec!["#1: new comment"]]
        );
    }

    #[test]
    fn what_was_said_on_lines_is_asked_only_for_a_pr_that_changed() {
        let asked = |memory: Option<&Memory>, prs: &mut Vec<Value>| {
            let ids = std::cell::RefCell::new(Vec::new());
            let said =
                json!({ "nodes": [{ "comments": { "nodes": [by("lee", "User", "Hi", 9)] } }] });
            add_lines(memory, prs, |some| {
                ids.borrow_mut().extend_from_slice(some);
                Ok(some
                    .iter()
                    .map(|id| json!({ "id": id, "reviewThreads": said }))
                    .collect())
            })
            .unwrap();
            ids.into_inner()
        };
        let at = |n: u64, over: Value| {
            let mut pr = pr(n, over);
            pr["id"] = format!("P{n}").into();
            pr
        };
        let mut first = vec![at(1, json!({})), at(2, json!({})), at(3, json!({}))];
        assert_eq!(asked(None, &mut first), ["P1", "P2", "P3"]);
        let quiet = [1, 2, 3].map(|n| at(n, json!({})));
        let (memory, _) = compare(None, "me", &quiet, true);
        let mut next = quiet.to_vec();
        assert_eq!(asked(Some(&memory), &mut next), [""; 0]);
        next[0]["updatedAt"] = "2026-01-09T00:00:00Z".into();
        next[1]["reviews"]["nodes"] = json!([by("lee", "User", "", 9)]);
        next[2]["commits"] = ci("FAILURE");
        assert_eq!(asked(Some(&memory), &mut next), ["P1", "P2"]);
        let (_, alerts) = compare(Some(memory), "me", &next, true);
        let titles: Vec<&str> = alerts.iter().map(|a| &*a.title).collect();
        assert_eq!(
            titles,
            ["#1: new comment", "#2: new comment", "#3: CI failed"]
        );
    }

    #[test]
    fn requested_changes_come_before_their_comments() {
        let mut review = by("lee", "User", "Please split\n this", 3);
        review["state"] = "CHANGES_REQUESTED".into();
        let thread =
            json!({ "nodes": [{ "comments": { "nodes": [by("lee", "User", "Here", 3)] } }] });
        let after = pr(
            1,
            json!({ "reviews": { "nodes": [review] }, "reviewThreads": thread, "commits": ci("FAILURE") }),
        );
        let (memory, _) = compare(None, "me", &[pr(1, json!({}))], true);
        let (_, alerts) = compare(Some(memory), "me", &[after], true);
        assert_eq!(alerts.len(), 1);
        assert_eq!(alerts[0].title, "#1: changes requested");
        assert_eq!(alerts[0].subtitle, "Add a page");
        assert_eq!(alerts[0].body, "lee: Please split this\nAlso: CI failed");
    }

    #[test]
    fn failed_ci_is_told_once_per_run_and_not_for_a_draft() {
        let at = |state: &str, draft: bool| {
            vec![pr(1, json!({ "commits": ci(state), "isDraft": draft }))]
        };
        assert_eq!(
            titles(&[
                at("SUCCESS", true),
                at("FAILURE", true),
                at("FAILURE", false),
                at("FAILURE", false),
                at("PENDING", false),
                at("FAILURE", false),
            ]),
            [
                vec![],
                vec![],
                vec!["#1: CI failed"],
                vec![],
                vec![],
                vec!["#1: CI failed"]
            ]
        );
    }

    #[test]
    fn failed_ci_is_not_told_when_you_do_not_want_it_and_the_rest_still_is() {
        let (memory, _) = compare(None, "me", &[pr(1, json!({}))], false);
        let over = json!({ "commits": ci("FAILURE"), "comments": { "nodes": [by("lee", "User", "Hi", 3)] } });
        let (memory, alerts) = compare(Some(memory), "me", &[pr(1, over.clone())], false);
        assert_eq!(alerts.len(), 1);
        assert_eq!(
            (&*alerts[0].title, &*alerts[0].body),
            ("#1: new comment", "lee: Hi")
        );
        // Wanted again, it does not bring up what is old.
        assert_eq!(compare(Some(memory), "me", &[pr(1, over)], true).1, []);
    }

    #[test]
    fn ready_is_told_once_per_commit() {
        let at = |state: &str, oid: &str| {
            vec![pr(
                1,
                json!({ "mergeStateStatus": state, "reviewDecision": "APPROVED", "headRefOid": oid }),
            )]
        };
        assert_eq!(
            titles(&[
                at("BLOCKED", "one"),
                at("CLEAN", "one"),
                at("UNKNOWN", "one"),
                at("CLEAN", "one"),
                at("CLEAN", "two")
            ]),
            [
                vec![],
                vec!["#1: ready to merge"],
                vec![],
                vec![],
                vec!["#1: ready to merge"]
            ]
        );
    }

    #[test]
    fn not_ready_while_something_else_is_pending() {
        let clean = json!({ "mergeStateStatus": "CLEAN", "reviewDecision": "APPROVED" });
        let with = |k: &str, v: Value| {
            let mut over = clean.clone();
            over[k] = v;
            vec![pr(1, over)]
        };
        for prs in [
            with("isDraft", true.into()),
            with("isInMergeQueue", true.into()),
            with("autoMergeRequest", json!({ "enabledAt": "x" })),
            with("reviewDecision", Value::Null),
            with("reviewDecision", "REVIEW_REQUIRED".into()),
            vec![
                pr(1, clean.clone()),
                pr(2, json!({ "headRefName": "main" })),
            ],
        ] {
            assert_eq!(titles(&[vec![], prs]), [NONE, NONE]);
        }
        assert_eq!(
            titles(&[vec![], vec![pr(1, clean)]])[1],
            ["#1: ready to merge"]
        );
    }

    #[test]
    fn a_pr_seen_later_does_not_bring_up_old_comments() {
        let with = |day| {
            pr(
                2,
                json!({ "comments": { "nodes": [by("lee", "User", "Hi", day)] } }),
            )
        };
        assert_eq!(
            titles(&[vec![pr(1, json!({}))], vec![with(1)]]),
            [NONE, NONE]
        );
        assert_eq!(
            titles(&[vec![pr(1, json!({}))], vec![with(3)]])[1],
            ["#2: new comment"]
        );
    }

    #[test]
    fn a_long_comment_is_cut_between_letters() {
        let text = "é".repeat(200);
        let q = quote(&Said {
            at: "",
            who: "lee",
            text: &text,
        });
        assert_eq!(q.chars().count(), "lee: ".len() + 161);
    }

    /// `SIFT_OWNER=<name> cargo test your_real_prs -- --ignored --nocapture` shows what would be told if all were new.
    #[test]
    #[ignore = "asks GitHub"]
    fn your_real_prs() {
        let store = Store::memory();
        let config = Config {
            owners: vec![std::env::var("SIFT_OWNER").unwrap()],
            ..Config::default()
        };
        assert_eq!(check(&store, &config).unwrap(), []);
        store.put(KEY, r#"{"newest":"","prs":{}}"#).unwrap();
        for a in check(&store, &config).unwrap() {
            println!("{a:#?}");
        }
        assert_eq!(check(&store, &config).unwrap(), []);
    }
}
