use super::*;
use serde_json::json;

const NOW: u64 = 1_767_571_200;

fn only_web() -> Config {
    Config {
        owners: vec!["acme".into()],
        repos: Some(vec!["acme/web".into()]),
        ..Config::default()
    }
}

fn thread(id: u64, repo: &str, number: u64, minute: u64) -> Value {
    json!({ "id": id.to_string(), "reason": "review_requested", "updated_at": format!("2026-01-05T00:{minute:02}:00Z"),
        "repository": { "name": repo, "owner": { "login": "acme" } },
        "subject": { "type": "PullRequest", "title": "Add a page", "url": format!("https://api.github.com/repos/acme/{repo}/pulls/{number}") } })
}

fn answer(status: &str, headers: &str, body: Value, error: &str) -> Said {
    Said {
        head: format!("HTTP/2.0 {status}\nX-Poll-Interval: 60\r\n{headers}"),
        body: body.to_string(),
        error: Some(error.to_string()).filter(|e| !e.is_empty()),
    }
}
fn ok(all: &[Value]) -> Said {
    answer(
        "200 OK",
        "Last-Modified: Mon, 05 Jan 2026 00:00:00 GMT",
        json!(all),
        "",
    )
}
fn unchanged() -> Said {
    answer("304 Not Modified", "", Value::Null, "gh: HTTP 304")
}

/// One that has looked around already, and found nothing.
fn listening() -> Listener {
    let mut l = Listener::default();
    l.only(only_web().scopes());
    assert_eq!(l.take(&ok(&[]), &only_web(), NOW), Heard::Nothing);
    l
}

fn numbers(heard: &Heard) -> Vec<u64> {
    let Heard::News(all) = heard else {
        return vec![];
    };
    (all.iter())
        .map(|n| match &n.about {
            About::Pr(pr) => pr.number,
            About::Branch { .. } => 0,
        })
        .collect()
}

#[test]
fn the_first_answer_is_no_news_and_each_thing_after_it_is_news_once() {
    let mut l = Listener::default();
    l.only(only_web().scopes());
    let mut hear = |all: &[Value]| numbers(&l.take(&ok(all), &only_web(), NOW));
    let old = thread(1, "web", 1, 1);
    assert_eq!(hear(std::slice::from_ref(&old)), [0; 0]);
    // Two in one minute, of which the second comes later.
    let (a, b) = (thread(2, "web", 2, 5), thread(3, "web", 3, 5));
    assert_eq!(hear(&[a.clone(), old.clone()]), [2]);
    assert_eq!(hear(&[b.clone(), a.clone(), old.clone()]), [3]);
    assert_eq!(hear(&[b, a, old]), [0; 0]);
    // The same PR again, and an older one that moved up from the next page.
    assert_eq!(hear(&[thread(2, "web", 2, 9), thread(8, "web", 8, 0)]), [2]);
}

#[test]
fn nothing_new_is_asked_for_in_the_way_that_is_free() {
    let mut l = Listener::default();
    assert_eq!(l.question().len(), 2);
    l = listening();
    let asked = "If-Modified-Since: Mon, 05 Jan 2026 00:00:00 GMT";
    assert_eq!(l.question()[2..], ["-H", asked]);
    let heard = l.take(&unchanged(), &only_web(), NOW + 60);
    assert_eq!((heard, l.answered()), (Heard::Nothing, NOW + 60));
    assert_eq!(l.question()[3], asked);
}

#[test]
fn nothing_stays_of_a_repository_that_is_not_allowed() {
    let mut l = listening();
    let mut check = thread(5, "secret", 5, 9);
    check["subject"] = json!({ "type": "CheckSuite", "title": "CI workflow run failed for feat/x branch", "url": null });
    let heard = l.take(&ok(&[thread(4, "secret", 4, 9), check]), &only_web(), NOW);
    assert_eq!(heard, Heard::Nothing);
    assert!(l.seen.is_empty() && l.newest.is_empty() && l.told.is_empty());
    assert!(!format!("{l:?}").contains("secret"));
    // Without a list there is nothing to ask for.
    l.only(vec![]);
    assert!(!l.is_due(NOW + 9999, 0, false));
}

#[test]
fn another_list_of_repositories_starts_over() {
    let mut l = listening();
    l.only(vec!["repo:acme/app".into()]);
    assert_eq!((l.answered(), l.question().len()), (0, 2));
    // GitHub's wait still counts.
    assert!(!l.is_due(NOW + 59, 0, false) && l.is_due(NOW + 60, 0, false));
}

#[test]
fn it_waits_as_long_as_github_says() {
    let mut l = listening();
    assert!(!l.is_due(NOW + 59, 0, false) && l.is_due(NOW + 60, 0, false));
    // Asked too often, here or by a check.
    assert!(!l.is_due(NOW + 60, NOW + 600, false));
    let busy = Said {
        head: "HTTP/2.0 200 OK\nX-Poll-Interval: 300\r".into(),
        body: "[]".into(),
        error: None,
    };
    l.take(&busy, &only_web(), NOW);
    assert!(!l.is_due(NOW + 299, 0, false) && l.is_due(NOW + 300, 0, false));
    // Never more often than each minute, whatever it says.
    assert_eq!(every("X-Poll-Interval: 1"), 60);
    assert_eq!(every("X-Poll-Interval: soon"), 60);
    // A clock that was set back a year.
    assert!(l.is_due(NOW - 365 * 86_400, 0, false));
}

#[test]
fn a_quiet_hour_asks_nothing_and_what_came_meanwhile_is_news_after_it() {
    let mut l = listening();
    let morning = NOW + 9 * 3600;
    assert!(!l.is_due(NOW + 3600, 0, true) && l.is_due(morning, 0, false));
    // Still from before the quiet hours, so nothing that came in them is too old to tell.
    assert_eq!(l.answered(), NOW);
    let heard = l.take(&ok(&[thread(2, "web", 2, 30)]), &only_web(), morning);
    assert_eq!(numbers(&heard), [2]);
}

#[test]
fn a_refusal_is_told_apart_from_asking_too_often_and_from_no_network() {
    let no = answer(
        "403 Forbidden",
        "",
        json!({}),
        "gh: Resource not accessible by personal access token (HTTP 403)",
    );
    let often = answer(
        "403 Forbidden",
        "Retry-After: 90",
        json!({}),
        "gh: You have exceeded a secondary rate limit (HTTP 403)",
    );
    let offline = Said {
        error: Some("error connecting to api.github.com".into()),
        ..Said::default()
    };
    let mut l = listening();
    assert_eq!(l.take(&often, &only_web(), NOW), Heard::Failed);
    assert_eq!(l.take(&offline, &only_web(), NOW), Heard::Failed);
    assert!(l.is_due(NOW + 60, 0, false));
    assert_eq!(l.take(&no, &only_web(), NOW), Heard::Refused);
    assert!(!l.is_due(NOW + 3599, 0, false) && l.is_due(NOW + 3600, 0, false));
    // The same when you turn it on.
    assert!(l.may_hear(&no, NOW).unwrap_err().contains("may not read"));
    for other in [often, offline] {
        let said = l.may_hear(&other, NOW).unwrap_err();
        assert!(said.starts_with("GitHub did not answer"), "{said}");
    }
    assert_eq!(l.may_hear(&answer("200 OK", "", json!(1), ""), NOW), Ok(()));
    assert!(!l.is_due(NOW + 59, 0, false));
}

#[test]
fn only_prs_and_checks_are_news_and_a_strange_answer_is_none() {
    let with = |subject: Value| {
        let mut t = thread(1, "web", 1, 9);
        t["subject"] = subject;
        about(&only_web(), &t)
    };
    assert_eq!(
        with(
            json!({ "type": "CheckSuite", "title": "Tests for all workflow run, Attempt #2 failed for feat/pay branch" })
        ),
        Some(About::Branch {
            owner: "acme".into(),
            repo: "web".into(),
            branch: "feat/pay".into()
        })
    );
    for other in [
        json!({ "type": "Issue", "url": "https://api.github.com/repos/acme/web/issues/1" }),
        json!({ "type": "PullRequest", "url": "https://api.github.com/repos/acme/web/pulls/x" }),
        json!({ "type": "PullRequest", "url": null }),
        json!({ "type": "CheckSuite", "title": "CI" }),
        Value::Null,
    ] {
        assert_eq!(with(other), None);
    }
    let mut l = listening();
    let strange = answer("200 OK", "", json!({ "message": "?" }), "");
    assert_eq!(l.take(&strange, &only_web(), NOW), Heard::Failed);
}

#[test]
fn one_thing_is_told_once_and_the_next_again() {
    let mut l = listening();
    let one = "2026-01-05T00:01:00Z";
    assert!(l.first_time("asked 1", one) && !l.first_time("asked 1", one));
    assert!(l.first_time("asked 2", one));
    assert!(l.first_time("asked 1", "2026-01-05T00:02:00Z") && !l.first_time("asked 1", one));
}
