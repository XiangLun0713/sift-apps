use super::{
    line::{Line, Verdict, judge},
    read::{as_one, line, trunk, with_names},
    undo::ask_for,
    *,
};
use serde_json::Value;

const A: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

fn web(number: u64) -> PrRef {
    PrRef {
        owner: "acme".into(),
        repo: "web".into(),
        number,
    }
}
fn merged(number: u64, at: &str, state: State) -> Merged {
    Merged {
        pr: web(number),
        title: "Load photos sooner".into(),
        base: "main".into(),
        commit: A.into(),
        at: at.into(),
        state,
        told: false,
        dropped: false,
        revert: None,
    }
}
fn broke(sure: bool) -> State {
    let checks = ["unit", "e2e"].map(|name| super::line::Check {
        name: name.into(),
        url: String::new(),
    });
    State::Broke {
        checks: checks.into(),
        sure,
        with: vec![],
    }
}
fn commit(oid: &str, parent: &str, state: &str) -> Value {
    json!({ "oid": oid, "parents": { "nodes": [{ "oid": parent }] }, "statusCheckRollup": { "contexts": {
        "checkRunCountsByState": [{ "state": state, "count": 2 }, { "state": "FAILURE", "count": 0 }],
        "statusContextCountsByState": [] } } })
}

#[test]
fn only_a_merge_into_the_default_branch_is_followed() {
    let pr = |base: &str, oid: &str| {
        json!({ "repository": { "name": "web", "owner": { "login": "acme" }, "defaultBranchRef": { "name": "main" } },
            "number": 21, "title": "x", "baseRefName": base, "mergedAt": "2026-01-02T00:00:00Z", "mergeCommit": { "oid": oid } })
    };
    assert_eq!(found(&pr("main", A)).unwrap().pr, web(21));
    assert_eq!(found(&pr("dates", A)), None);
    assert_eq!(found(&pr("main", "")), None);
}

#[test]
fn commits_that_a_merge_brought_along_are_not_the_branch() {
    let history = json!({ "nodes": [commit("m2", "m1", "SUCCESS"), commit("side", "m0", "FAILURE"), commit("m1", "m0", "CANCELLED")] });
    let all = [
        ("m2".to_string(), Verdict::Green),
        ("m1".into(), Verdict::None),
    ];
    assert_eq!(trunk(&history), all);
}

#[test]
fn a_merge_is_found_on_the_branch_or_under_a_gap() {
    let older = json!({ "history": { "nodes": [commit("m1", "m0", "FAILURE"), commit("m0", "x", "SUCCESS")] } });
    let of = |tip: Value| {
        let repo = json!({ "ref": { "target": { "history": { "nodes": tip } } }, "object": older });
        let l = line(&repo, "m1").unwrap();
        (l.commits.len(), l.at, l.gap)
    };
    let near = json!([commit("m2", "m1", "SUCCESS"), commit("m1", "m0", "FAILURE")]);
    assert_eq!(of(near), (3, 1, false));
    assert_eq!(of(json!([commit("m9", "m8", "SUCCESS")])), (3, 1, true));
    assert_eq!(line(&json!({}), "m1"), None);
}

#[test]
fn the_newest_run_of_a_check_counts_and_a_commit_names_the_pr_it_is_the_merge_of() {
    let run = |id: u64, end: Value| {
        json!({ "databaseId": id, "name": "unit", "status": "COMPLETED", "conclusion": end, "detailsUrl": format!("https://x/{id}"),
            "checkSuite": { "workflowRun": { "workflow": { "name": "CI" } } } })
    };
    let running =
        json!({ "databaseId": 3, "name": "e2e", "status": "IN_PROGRESS", "conclusion": null });
    let status = json!({ "context": "deploy", "state": "FAILURE", "targetUrl": "https://y" });
    let pr = |n: u64, oid: &str| {
        json!({ "number": n, "title": "x", "author": null, "mergeCommit": { "oid": oid },
        "repository": { "name": "web", "owner": { "login": "acme" } } })
    };
    let all = [
        run(2, "SUCCESS".into()),
        run(1, "FAILURE".into()),
        running,
        status,
    ];
    let c = with_names(
        &json!({ "oid": "m1", "associatedPullRequests": { "nodes": [pr(5, "m9"), pr(6, "m1")] },
        "statusCheckRollup": { "contexts": { "nodes": all } } }),
    );
    assert_eq!(c.by.unwrap().pr, web(6));
    let said: Vec<_> = (c.checks.iter())
        .map(|(n, (v, u))| (&**n, *v, &**u))
        .collect();
    let want = [
        ("CI / unit", Verdict::Green, "https://x/2"),
        ("deploy", Verdict::Red, "https://y"),
        ("e2e", Verdict::Open, ""),
    ];
    assert_eq!(said, want);
}

#[test]
fn too_many_checks_to_name_are_compared_as_one() {
    let commits = vec![
        ("m1".to_string(), Verdict::Red),
        ("m0".into(), Verdict::Green),
    ];
    let line = Line {
        commits,
        at: 0,
        gap: false,
    };
    let page = json!({ "hasNextPage": true });
    let of = |oid: &str| json!({ "oid": oid, "statusCheckRollup": { "contexts": { "pageInfo": page, "nodes": [] } } });
    let mut all = [with_names(&of("m1")), with_names(&of("m0"))];
    as_one(&mut all, &line);
    let State::Broke { checks, sure, .. } = judge(&all, "m1") else {
        panic!()
    };
    assert_eq!((list(&checks), sure), (String::new(), true));
}

#[test]
fn an_alert_comes_once_and_says_how_sure_it_is() {
    let mut m = merged(21, "2026-01-02", broke(true));
    let (pr, title, _, body) = alarm(&mut m).unwrap();
    assert_eq!((pr, &*title), (web(21), "#21 broke main"));
    assert_eq!(body, "Failed: unit, e2e");
    assert_eq!(alarm(&mut m), None);
    let mut m = merged(22, "2026-01-02", broke(false));
    assert_eq!(alarm(&mut m).unwrap().1, "#22 may have broken main");
    let mut m = merged(23, "2026-01-02", State::Green);
    assert_eq!(alarm(&mut m), None);
}

#[test]
fn what_you_did_survives_the_next_check() {
    let store = Store::memory();
    let (old, new) = ("2026-01-01T00:00:00Z", "2026-01-09T00:00:00Z");
    let mut yours = merged(21, new, broke(true));
    (yours.dropped, yours.revert) = (true, Some(30));
    let last = merged(20, old, State::Green);
    change(&store, |all| all.extend([yours.clone(), last])).unwrap();
    let again = merged(21, new, State::Waiting { running: false });
    change(&store, |all| {
        take_in(all, vec![again], "2026-01-02T00:00:00Z")
    })
    .unwrap();
    assert_eq!(known(&store), [yours]);
}

#[test]
fn a_broken_one_is_followed_longest_and_a_quiet_one_shows_shortest() {
    let (now, past) = ("2026-01-09T12:00:00Z", "2026-01-05T00:00:00Z");
    let waits = |running| State::Waiting { running };
    let two = "2026-01-07T12:00:00Z";
    for (state, at, due) in [
        (broke(true), past, true),
        (waits(true), past, false),
        (waits(true), now, true),
        (State::Green, now, false),
    ] {
        assert_eq!(is_due(&merged(1, at, state), two), due);
    }
    let (hours, day) = ("2026-01-09T09:00:00Z", "2026-01-08T12:00:00Z");
    let early = "2026-01-09T08:00:00Z";
    assert!(matters(&merged(1, early, State::Green), hours, day));
    assert!(matters(&merged(1, early, waits(true)), hours, day));
    assert!(!matters(&merged(1, early, waits(false)), hours, day));
    assert!(matters(&merged(1, past, broke(true)), hours, day));
    let mut m = merged(1, now, broke(true));
    m.dropped = true;
    assert!(!matters(&m, hours, day) && !is_due(&m, two));
}

#[test]
fn times_are_written_as_github_writes_them() {
    let now = ago(&Store::memory(), "-2 days").unwrap();
    assert_eq!((now.len(), &now[10..11], &now[19..]), (20, "T", "Z"));
}

#[test]
fn a_revert_is_only_for_your_own_merge_as_you_saw_it() {
    let p = |over: Value| {
        let mut p = json!({ "id": "PR_1", "viewerDidAuthor": true, "state": "MERGED", "mergeCommit": { "oid": A } });
        for (k, v) in over.as_object().unwrap() {
            p[k] = v.clone();
        }
        p
    };
    let ask = ask_for(&p(json!({})), A, " Revert \"x\" ", "Reverts acme/web#21").unwrap();
    assert!(!ask["query"].as_str().unwrap().contains("acme"));
    assert_eq!(
        ask["variables"],
        json!({ "p": "PR_1", "t": "Revert \"x\"", "b": "Reverts acme/web#21" })
    );
    for over in [
        json!({ "viewerDidAuthor": false }),
        json!({ "state": "OPEN" }),
        json!({ "mergeCommit": { "oid": "b".repeat(40) } }),
        json!({ "mergeCommit": null }),
    ] {
        assert!(ask_for(&p(over.clone()), A, "x", "").is_err(), "{over}");
    }
    assert!(ask_for(&p(json!({})), A, " ", "").is_err());
}

/// `SIFT_PR=owner/repo/1 cargo test follows_a_real_merge -- --ignored --nocapture` only reads.
#[test]
#[ignore = "asks GitHub"]
fn follows_a_real_merge() {
    let pr = PrRef::parse(&format!("sift://pr/{}", std::env::var("SIFT_PR").unwrap())).unwrap();
    let query = format!(
        "query($o:String!,$r:String!,$n:Int!){{repository(owner:$o,name:$r){{pullRequest(number:$n){{...F}}}}}} {MERGED}"
    );
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    let answer = crate::github::graphql(&query, &vars).unwrap();
    let m = found(&answer["data"]["repository"]["pullRequest"]).unwrap();
    println!("{:#?}", look(&m));
}
