//! Changing the text, labels and reviewers of one of your own PRs.

use crate::{github, pr::PrRef};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

const LOOK: &str = "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){viewerDidAuthor state title body labels(first:50){nodes{name color}} reviewRequests(first:50){nodes{requestedReviewer{... on User{login} ... on Team{slug}}}} latestReviews(first:50){nodes{author{__typename login} state}}}}}";
const FIND: &str = "query($o:String!,$r:String!,$q:String!){repository(owner:$o,name:$r){labels(first:8,query:$q){nodes{name color}} assignableUsers(first:8,query:$q){nodes{login name}}} repositoryOwner(login:$o){... on Organization{teams(first:5,query:$q){nodes{slug name}}}}}";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Label {
    name: String,
    color: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Reviewer {
    /// A login, or a team's short name.
    name: String,
    team: bool,
    note: String,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Now {
    title: String,
    body: String,
    labels: Vec<Label>,
    asked: Vec<Reviewer>,
    /// People who have reviewed it and are not asked at the moment.
    reviewed: Vec<Reviewer>,
}

#[derive(Debug, Serialize)]
pub struct Found {
    labels: Vec<Label>,
    people: Vec<Reviewer>,
}

/// Only what you changed. The text comes with what it was, so an edit by someone else is not lost.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Edit {
    title: Option<[String; 2]>,
    body: Option<[String; 2]>,
    add_labels: Vec<String>,
    drop_labels: Vec<String>,
    add_people: Vec<String>,
    drop_people: Vec<String>,
    add_teams: Vec<String>,
    drop_teams: Vec<String>,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

fn labels(v: &Value) -> Vec<Label> {
    let one = |l: &Value| Label {
        name: s(&l["name"]).into(),
        color: s(&l["color"]).into(),
    };
    nodes(v).map(one).collect()
}

fn person(name: &Value, team: bool, note: &str) -> Option<Reviewer> {
    Some(Reviewer {
        name: name.as_str()?.into(),
        team,
        note: note.into(),
    })
}

fn read(p: &Value) -> Now {
    let asked: Vec<Reviewer> = nodes(&p["reviewRequests"])
        .map(|r| &r["requestedReviewer"])
        .filter_map(|r| person(&r["login"], false, "").or_else(|| person(&r["slug"], true, "")))
        .collect();
    let reviewed = nodes(&p["latestReviews"])
        .filter(|r| r["author"]["__typename"] == "User")
        .filter_map(|r| {
            let did = match s(&r["state"]) {
                "APPROVED" => "approved",
                "CHANGES_REQUESTED" => "asked for changes",
                _ => "commented",
            };
            person(&r["author"]["login"], false, did)
        })
        .filter(|r| !asked.iter().any(|a| a.name == r.name))
        .collect();
    Now {
        title: s(&p["title"]).into(),
        body: s(&p["body"]).into(),
        labels: labels(&p["labels"]),
        asked,
        reviewed,
    }
}

fn fetch(pr: &PrRef) -> Result<Now, String> {
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    let found = github::graphql(LOOK, &vars)?;
    let p = &found["data"]["repository"]["pullRequest"];
    if p["viewerDidAuthor"] != true || p["state"] != "OPEN" {
        return Err("This is not an open PR of yours".into());
    }
    Ok(read(p))
}

pub fn look(pr: &PrRef) -> Result<Now, String> {
    fetch(pr)
}

pub fn find(pr: &PrRef, text: &str) -> Result<Found, String> {
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("q", text)];
    let found = github::graphql(FIND, &vars)?;
    let (repo, org) = (
        &found["data"]["repository"],
        &found["data"]["repositoryOwner"],
    );
    let users =
        nodes(&repo["assignableUsers"]).filter_map(|u| person(&u["login"], false, s(&u["name"])));
    let teams = nodes(&org["teams"]).filter_map(|t| person(&t["slug"], true, s(&t["name"])));
    Ok(Found {
        labels: labels(&repo["labels"]),
        people: users.chain(teams).collect(),
    })
}

type Call = (&'static str, String, Value);

/// The calls for an edit, or why it must not be made.
fn calls(pr: &PrRef, now: &Now, e: &Edit) -> Result<Vec<Call>, String> {
    let base = format!("repos/{}/{}", pr.owner, pr.repo);
    let (pull, issue) = (
        format!("{base}/pulls/{}", pr.number),
        format!("{base}/issues/{}", pr.number),
    );
    let mut text = json!({});
    // GitHub's own editor saves Windows line endings, and this window does not show the difference.
    let same = |a: &str, b: &str| a.replace("\r\n", "\n") == b.replace("\r\n", "\n");
    for (field, change, is) in [
        ("title", &e.title, &now.title),
        ("body", &e.body, &now.body),
    ] {
        let Some([was, new]) = change else { continue };
        if !same(was, is) {
            return Err(format!(
                "Someone changed the {} while you were editing, so nothing was saved.",
                if field == "body" {
                    "description"
                } else {
                    field
                }
            ));
        }
        if field == "title" && new.trim().is_empty() {
            return Err("A PR needs a title".into());
        }
        text[field] = if field == "title" { new.trim() } else { new }.into();
    }
    let mut out: Vec<Call> = Vec::new();
    if text != json!({}) {
        out.push(("PATCH", pull.clone(), text));
    }
    if !e.add_labels.is_empty() {
        let body = json!({ "labels": e.add_labels });
        out.push(("POST", format!("{issue}/labels"), body));
    }
    for l in &e.drop_labels {
        let name = github::encode(l).replace('/', "%2F");
        out.push(("DELETE", format!("{issue}/labels/{name}"), json!({})));
    }
    let who = |people: &[String], teams: &[String]| json!({ "reviewers": people, "team_reviewers": teams });
    let url = format!("{pull}/requested_reviewers");
    if !e.add_people.is_empty() || !e.add_teams.is_empty() {
        out.push(("POST", url.clone(), who(&e.add_people, &e.add_teams)));
    }
    if !e.drop_people.is_empty() || !e.drop_teams.is_empty() {
        out.push(("DELETE", url, who(&e.drop_people, &e.drop_teams)));
    }
    Ok(out)
}

/// Pictures can only be added by the call that saves the description, so that part goes there.
pub fn save(pr: &PrRef, edit: &Edit, images: &[github::Image]) -> Result<String, String> {
    let mut all = calls(pr, &fetch(pr)?, edit)?;
    let mut warning = String::new();
    if let (false, Some([_, body])) = (images.is_empty(), &edit.body) {
        warning = github::with_pictures(pr, "edit", body, images)?;
        without_body(&mut all);
    }
    let count = all.len();
    for (i, (method, url, body)) in all.iter().enumerate() {
        let args = ["api", url, "--method", method, "--input", "-", "--silent"];
        github::send(&args, body).map_err(|e| match i {
            0 => e,
            _ => format!("{i} of {count} changes were saved, then: {e}"),
        })?;
    }
    Ok(warning)
}

fn without_body(all: &mut Vec<Call>) {
    if let Some(text) = all.first_mut().filter(|c| c.0 == "PATCH") {
        if let Some(fields) = text.2.as_object_mut() {
            fields.remove("body");
        }
        if text.2 == json!({}) {
            all.remove(0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pr() -> PrRef {
        PrRef {
            owner: "acme".into(),
            repo: "web".into(),
            number: 7,
        }
    }

    fn now() -> Now {
        read(&json!({
            "title": "Old", "body": "a\r\nb", "labels": { "nodes": [{ "name": "ui/x", "color": "fff" }] },
            "reviewRequests": { "nodes": [{ "requestedReviewer": { "login": "lee" } }, { "requestedReviewer": { "slug": "web" } }, { "requestedReviewer": null }] },
            "latestReviews": { "nodes": [{ "author": { "__typename": "User", "login": "lee" }, "state": "APPROVED" }, { "author": { "__typename": "User", "login": "kim" }, "state": "CHANGES_REQUESTED" }, { "author": { "__typename": "Bot", "login": "ci" }, "state": "COMMENTED" }] },
        }))
    }

    fn edit(v: Value) -> Edit {
        serde_json::from_value(v).unwrap()
    }

    #[test]
    fn knows_who_is_asked_and_who_has_reviewed() {
        let n = now();
        let names = |all: &[Reviewer]| {
            all.iter()
                .map(|r| (r.name.clone(), r.team))
                .collect::<Vec<_>>()
        };
        assert_eq!(
            names(&n.asked),
            [("lee".into(), false), ("web".into(), true)]
        );
        assert_eq!(names(&n.reviewed), [("kim".into(), false)]);
        assert_eq!(n.reviewed[0].note, "asked for changes");
    }

    #[test]
    fn sends_only_what_changed() {
        assert_eq!(calls(&pr(), &now(), &Edit::default()).unwrap(), []);
        let e = edit(
            json!({ "title": ["Old", " New "], "drop_labels": ["ui/x y"], "add_people": ["kim"], "drop_teams": ["web"] }),
        );
        assert_eq!(
            calls(&pr(), &now(), &e).unwrap(),
            [
                (
                    "PATCH",
                    "repos/acme/web/pulls/7".into(),
                    json!({ "title": "New" })
                ),
                (
                    "DELETE",
                    "repos/acme/web/issues/7/labels/ui%2Fx%20y".into(),
                    json!({})
                ),
                (
                    "POST",
                    "repos/acme/web/pulls/7/requested_reviewers".into(),
                    json!({ "reviewers": ["kim"], "team_reviewers": [] })
                ),
                (
                    "DELETE",
                    "repos/acme/web/pulls/7/requested_reviewers".into(),
                    json!({ "reviewers": [], "team_reviewers": ["web"] })
                ),
            ]
        );
    }

    #[test]
    fn a_description_with_pictures_is_not_sent_twice() {
        let both =
            edit(json!({ "title": ["Old", "New"], "body": ["a\nb", "c"], "add_labels": ["x"] }));
        let mut all = calls(&pr(), &now(), &both).unwrap();
        without_body(&mut all);
        assert_eq!((all.len(), &all[0].2), (2, &json!({ "title": "New" })));
        let only = edit(json!({ "body": ["a\nb", "c"], "add_labels": ["x"] }));
        let mut all = calls(&pr(), &now(), &only).unwrap();
        without_body(&mut all);
        assert_eq!((all.len(), all[0].0), (1, "POST"));
    }

    #[test]
    fn never_overwrites_an_edit_by_someone_else() {
        let e = |v| calls(&pr(), &now(), &edit(v));
        assert!(
            e(json!({ "body": ["other", "mine"] }))
                .unwrap_err()
                .contains("description")
        );
        assert!(e(json!({ "title": ["Old", "  "] })).is_err());
        // The same text with other line endings is no edit.
        assert!(e(json!({ "body": ["a\nb", "c"] })).is_ok());
    }

    /// `SIFT_PR=owner/repo/1 cargo test find_real_labels -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn find_real_labels() {
        let pr = PrRef::parse(&format!("sift://pr/{}", std::env::var("SIFT_PR").unwrap())).unwrap();
        let n = look(&pr).unwrap();
        println!(
            "{} | {} letters | {:?} | {:?} | {:?}",
            n.title,
            n.body.len(),
            n.labels,
            n.asked,
            n.reviewed
        );
        println!("{:#?}", find(&pr, "front").unwrap());
    }
}
