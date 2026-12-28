//! Whether you were really asked or named just now. The reason that GitHub gives stays with a PR, also for later news.

use crate::{
    alerts::{Said, is_bot, said},
    github,
    pr::PrRef,
    store::Store,
};
use serde_json::Value;

/// GitHub's news comes a little after what it is about, and its clock is not this Mac's.
const LATE: u64 = 300;

/// The time from which something counts as new, as GitHub writes it. `before` is when GitHub last answered.
pub fn fresh(store: &Store, before: u64) -> Result<String, String> {
    store
        .db()
        .query_row(
            "select strftime('%Y-%m-%dT%H:%M:%SZ', ?, 'unixepoch')",
            [before.saturating_sub(LATE) as i64],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
}

#[derive(Debug, PartialEq)]
pub struct Asked {
    pub at: String,
    /// A team was asked, not you by name.
    pub team: bool,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}
fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

/// When your review was last asked for, if it still is. A team counts until you have reviewed, because GitHub does not
/// say here which teams you are in.
pub fn asked(raw: &Value, me: &str) -> Option<Asked> {
    let who = |v: &Value| {
        let r = &v["requestedReviewer"];
        (s(&r["login"]) == me, r["slug"].is_string())
    };
    let waiting: Vec<_> = nodes(&raw["reviewRequests"]).map(who).collect();
    let you = waiting.iter().any(|w| w.0);
    if !you && !waiting.iter().any(|w| w.1) {
        return None;
    }
    let at = nodes(&raw["timelineItems"])
        .filter(|e| if you { who(e).0 } else { who(e).1 })
        .map(|e| s(&e["createdAt"]))
        .max()
        .unwrap_or_default();
    let reviewed = s(&raw["viewerLatestReview"]["submittedAt"]);
    (you || reviewed.is_empty() || reviewed < at).then(|| Asked {
        at: at.into(),
        team: !you,
    })
}

const TALK: &str = "author{__typename login} bodyText createdAt";

/// The newest that was said on a PR, and its description.
pub fn talk(pr: &PrRef) -> Result<Value, String> {
    let query = format!(
        "query($o:String!,$r:String!,$n:Int!){{repository(owner:$o,name:$r){{pullRequest(number:$n){{{TALK} comments(last:30){{nodes{{{TALK}}}}} reviews(last:30){{nodes{{{TALK}}}}} reviewThreads(last:50){{nodes{{comments(last:5){{nodes{{{TALK}}}}}}}}}}}}}}}"
    );
    let number = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*number)];
    Ok(github::graphql(&query, &vars)?["data"]["repository"]["pullRequest"].take())
}

/// Whether a text holds `@name`, and not only the start of a longer one.
fn names(text: &str, name: &str) -> bool {
    let (text, name) = (
        text.to_ascii_lowercase(),
        format!("@{}", name.to_ascii_lowercase()),
    );
    let part = |c: char| c.is_ascii_alphanumeric() || c == '-' || c == '_';
    text.match_indices(&name).any(|(i, _)| {
        !text[..i].ends_with(part) && !text[i + name.len()..].starts_with(|c| part(c) || c == '/')
    })
}

/// Whether a text names a team of this owner. Which one is yours, GitHub does not say here.
fn names_team(text: &str, owner: &str) -> bool {
    let team = format!("@{}/", owner.to_ascii_lowercase());
    text.to_ascii_lowercase().contains(&team)
}

/// The newest in which a person names you, or a team of `team`.
pub fn named<'a>(talk: &'a Value, me: &str, team: Option<&str>) -> Option<Said<'a>> {
    std::iter::once(talk)
        .chain(nodes(&talk["comments"]))
        .chain(nodes(&talk["reviews"]))
        .chain(nodes(&talk["reviewThreads"]).flat_map(|t| nodes(&t["comments"])))
        .filter(|c| !is_bot(c))
        .map(|c| said(c, "createdAt"))
        .filter(|c| c.who != me)
        .filter(|c| names(c.text, me) || team.is_some_and(|o| names_team(c.text, o)))
        .max_by_key(|c| c.at)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn user(login: &str) -> Value {
        json!({ "__typename": "User", "login": login })
    }
    fn team() -> Value {
        json!({ "__typename": "Team", "slug": "web" })
    }
    fn at(day: u32) -> String {
        format!("2026-01-{day:02}T00:00:00Z")
    }
    fn pr(waiting: &[Value], events: &[(Value, u32)], reviewed: Option<u32>) -> Value {
        let requested = |r: &Value| json!({ "requestedReviewer": r });
        json!({ "reviewRequests": { "nodes": waiting.iter().map(requested).collect::<Vec<_>>() },
            "timelineItems": { "nodes": events.iter().map(|(who, day)| json!({ "requestedReviewer": who, "createdAt": at(*day) })).collect::<Vec<_>>() },
            "viewerLatestReview": reviewed.map(|day| json!({ "submittedAt": at(day) })) })
    }

    #[test]
    fn your_review_counts_while_it_is_asked_for_and_from_when_it_last_was() {
        let (me, kim) = (user("robin"), user("kim"));
        let events = [(me.clone(), 2), (kim.clone(), 4), (me.clone(), 3)];
        let asked = |p: Value| super::asked(&p, "robin").map(|a| (a.at, a.team));
        assert_eq!(
            asked(pr(&[me, kim.clone()], &events, Some(9))),
            Some((at(3), false))
        );
        assert_eq!(asked(pr(&[kim], &events, None)), None);
        let events = [(team(), 5)];
        assert_eq!(asked(pr(&[team()], &events, None)), Some((at(5), true)));
        assert_eq!(asked(pr(&[team()], &events, Some(4))), Some((at(5), true)));
        assert_eq!(asked(pr(&[team()], &events, Some(6))), None);
    }

    #[test]
    fn a_name_counts_only_as_a_whole() {
        for yes in ["@robin", "Hi @Robin, look", "(@robin)", "ok @robin."] {
            assert!(names(yes, "robin"), "{yes}");
        }
        for no in [
            "robin",
            "@robinson",
            "@robin-b",
            "me@robin",
            "@robin/web",
            "é",
        ] {
            assert!(!names(no, "robin"), "{no}");
        }
    }

    #[test]
    fn the_newest_mention_by_a_person_is_told() {
        let by = |who: &str, kind: &str, text: &str, day: u32| json!({ "author": { "__typename": kind, "login": who }, "bodyText": text, "createdAt": at(day) });
        let mut talk = by("kim", "User", "For @robin", 1);
        let who =
            |t: &Value, team| named(t, "robin", team).map(|s| (s.at.to_string(), s.text.len()));
        assert_eq!(who(&talk, None), Some((at(1), 10)));
        talk["comments"] = json!({ "nodes": [by("lee", "User", "@robin?", 3), by("lee", "User", "Never mind", 4),
            by("ci", "Bot", "@robin", 5), by("robin", "User", "@robin", 6)] });
        talk["reviewThreads"] =
            json!({ "nodes": [{ "comments": { "nodes": [by("lee", "User", "@robin", 2)] } }] });
        assert_eq!(who(&talk, None), Some((at(3), 7)));
        talk["reviews"] = json!({ "nodes": [by("lee", "User", "@acme/web please", 7)] });
        assert_eq!(who(&talk, None), Some((at(3), 7)));
        assert_eq!(who(&talk, Some("acme")), Some((at(7), 16)));
    }

    #[test]
    fn what_counts_as_new_starts_a_little_before_the_last_answer() {
        let store = Store::memory();
        assert_eq!(
            fresh(&store, 1_767_571_200).unwrap(),
            "2026-01-04T23:55:00Z"
        );
    }
}
