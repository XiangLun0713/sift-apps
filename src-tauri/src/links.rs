//! Links to a place in a PR, and finding that place. A GitHub address is read by `src/links/address.ts` and
//! by the Chrome extension. All three are tested with `src/links/cases.json`.

use crate::{app::ours, feature, github, pr::PrRef};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
#[cfg(test)]
use std::fmt;
use tauri::AppHandle;

mod early;
mod web;
pub use early::Early;

feature![link_place];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Side {
    Left,
    Right,
}

/// The place inside a PR that a link points at. Comments carry GitHub's numbers, and a file the hash of its path.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Spot {
    Comment {
        id: String,
    },
    #[serde(rename = "line comment")]
    LineComment {
        id: String,
    },
    Review {
        id: String,
    },
    Commit {
        id: String,
    },
    File {
        id: String,
        line: Option<u32>,
        side: Side,
    },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Link {
    #[serde(flatten)]
    pub pr: PrRef,
    pub spot: Option<Spot>,
}

/// GitHub's number of a comment, kept as text.
fn number(s: &str) -> Option<String> {
    let ok = (1..=20).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit());
    ok.then(|| s.into())
}

fn hex(s: &str, len: std::ops::RangeInclusive<usize>) -> Option<String> {
    let ok = len.contains(&s.len()) && s.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
    ok.then(|| s.into())
}

/// `R12` or `L3`.
fn line(s: &str) -> Option<(Side, u32)> {
    let side = match s.bytes().next()? {
        b'L' => Side::Left,
        b'R' => Side::Right,
        _ => return None,
    };
    let n = number(&s[1..]).filter(|n| n.len() <= 9)?;
    Some((side, n.parse().ok()?))
}

impl Link {
    /// Any page can open a `sift://` link, so everything but the exact shape is refused.
    pub fn from_sift(link: &str) -> Option<Self> {
        let mut parts = link.strip_prefix("sift://pr/")?.splitn(4, '/');
        let (owner, repo, n) = (parts.next()?, parts.next()?, parts.next()?);
        let pr = PrRef::parse(&format!("sift://pr/{owner}/{repo}/{n}"))?;
        let Some(place) = parts.next() else {
            return Some(Self { pr, spot: None });
        };
        let (kind, id) = place.split_once('/')?;
        let spot = match kind {
            "comment" => Spot::Comment { id: number(id)? },
            "line-comment" => Spot::LineComment { id: number(id)? },
            "review" => Spot::Review { id: number(id)? },
            "commit" => Spot::Commit {
                id: hex(id, 7..=40)?,
            },
            "file" => {
                let (id, at) = match id.split_once('/') {
                    Some((id, at)) => (id, Some(line(at)?)),
                    None => (id, None),
                };
                Spot::File {
                    id: hex(id, 64..=64)?,
                    line: at.map(|a| a.1),
                    side: at.map_or(Side::Right, |a| a.0),
                }
            }
            _ => return None,
        };
        Some(Self {
            pr,
            spot: Some(spot),
        })
    }
}

/// More than anybody has open, so a page cannot fill the window.
const MOST: usize = 50;

/// All open tabs in one link: `sift://prs/acme/web/1+globex/web/2/comment/7`. One bad part refuses them all.
pub fn several(link: &str) -> Option<Vec<Link>> {
    let all: Option<Vec<Link>> = link
        .strip_prefix("sift://prs/")?
        .split('+')
        .map(|one| Link::from_sift(&format!("sift://pr/{one}")))
        .collect();
    all.filter(|a| a.len() <= MOST)
}

impl From<PrRef> for Link {
    fn from(pr: PrRef) -> Self {
        Self { pr, spot: None }
    }
}

#[cfg(test)]
impl fmt::Display for Link {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.pr)?;
        match &self.spot {
            None => Ok(()),
            Some(Spot::Comment { id }) => write!(f, "/comment/{id}"),
            Some(Spot::LineComment { id }) => write!(f, "/line-comment/{id}"),
            Some(Spot::Review { id }) => write!(f, "/review/{id}"),
            Some(Spot::Commit { id }) => write!(f, "/commit/{id}"),
            Some(Spot::File { id, line, side }) => {
                write!(f, "/file/{id}")?;
                let side = if *side == Side::Left { 'L' } else { 'R' };
                line.map_or(Ok(()), |n| write!(f, "/{side}{n}"))
            }
        }
    }
}

/// Where Sift shows it. The interface knows threads and remarks by GitHub's other ids, and files by their path.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Place {
    Thread {
        id: String,
        path: String,
        line: Option<u64>,
    },
    Remark {
        id: String,
    },
    File {
        path: String,
        line: Option<u32>,
        side: Side,
    },
}

// The same threads and remarks as Sift loads for the screen, so it never names one that is not there.
const IDS: &str = "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){comments(last:100){nodes{id fullDatabaseId}} reviews(last:60){nodes{id fullDatabaseId bodyText}} reviewThreads(first:60){nodes{id path line comments(first:20){nodes{fullDatabaseId pullRequestReview{fullDatabaseId}}}}}}}}";

fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

/// GitHub sends these numbers as text, because they can be too large for a number.
fn is(v: &Value, id: &str) -> bool {
    v["fullDatabaseId"].as_str() == Some(id)
}

fn thread(pr: &Value, fits: impl Fn(&Value) -> bool) -> Option<Place> {
    let t = nodes(&pr["reviewThreads"]).find(|t| nodes(&t["comments"]).any(&fits))?;
    Some(Place::Thread {
        id: t["id"].as_str()?.into(),
        path: t["path"].as_str()?.into(),
        line: t["line"].as_u64(),
    })
}

fn remark(list: &Value, id: &str) -> Option<Place> {
    let c = nodes(list).find(|c| is(c, id))?;
    // A review without words of its own is not on screen. Its comments on lines are.
    if c["bodyText"].as_str().is_some_and(|b| b.trim().is_empty()) {
        return None;
    }
    Some(Place::Remark {
        id: c["id"].as_str()?.into(),
    })
}

fn said(pr: &Value, spot: &Spot) -> Option<Place> {
    match spot {
        Spot::Comment { id } => remark(&pr["comments"], id),
        Spot::LineComment { id } => thread(pr, |c| is(c, id)),
        Spot::Review { id } => {
            remark(&pr["reviews"], id).or_else(|| thread(pr, |c| is(&c["pullRequestReview"], id)))
        }
        _ => None,
    }
}

fn hash(path: &str) -> String {
    let all = Sha256::digest(path.as_bytes());
    all.iter().map(|b| format!("{b:02x}")).collect()
}

/// Null when Sift cannot show it, such as a comment that was deleted. `paths` are the files of the PR.
pub fn place(pr: &PrRef, spot: &Spot, paths: &[String]) -> Result<Option<Place>, String> {
    match spot {
        // The interface has the list of commits.
        Spot::Commit { .. } => Ok(None),
        Spot::File { id, line, side } => {
            let path = paths.iter().find(|p| hash(p) == *id);
            Ok(path.map(|p| Place::File {
                path: p.clone(),
                line: *line,
                side: *side,
            }))
        }
        _ => {
            let n = pr.number.to_string();
            let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
            let all = github::graphql(IDS, &vars)?;
            Ok(said(&all["data"]["repository"]["pullRequest"], spot))
        }
    }
}

#[tauri::command(async)]
fn link_place(
    app: AppHandle,
    pr: PrRef,
    spot: Spot,
    paths: Vec<String>,
) -> Result<Option<Place>, String> {
    ours(&app, &pr)?;
    place(&pr, &spot, &paths)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn cases() -> Value {
        serde_json::from_str(include_str!("../../src/links/cases.json")).unwrap()
    }

    /// The build tells macOS about these. They have the name of a plugin that Sift no longer uses, so they look unused.
    #[test]
    fn macos_is_told_which_links_are_for_sift() {
        let all: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let schemes = &all["plugins"]["deep-link"]["desktop"]["schemes"];
        assert_eq!(*schemes, json!(["sift", "http", "https"]));
    }

    #[test]
    fn reads_what_the_extension_writes() {
        let all = cases();
        for c in all["spots"].as_array().unwrap() {
            let sift = format!("sift://pr/acme/web.app/42{}", c["sift"].as_str().unwrap());
            let link = Link::from_sift(&sift).expect(&sift);
            assert_eq!(link.pr.to_string(), "sift://pr/acme/web.app/42");
            assert_eq!(
                serde_json::to_value(&link.spot).unwrap(),
                c["spot"],
                "{sift}"
            );
            assert_eq!(link.to_string(), sift);
        }
    }

    #[test]
    fn refuses_other_places() {
        for end in [
            "/",
            "/files",
            "/comment",
            "/comment/",
            "/comment/x",
            "/comment/7/8",
            "/comment/7?x=1",
            "/commit/abc",
            "/commit/$(id)",
            "/file/abc",
            "/file/../R1",
        ] {
            let link = format!("sift://pr/acme/web/1{end}");
            assert_eq!(Link::from_sift(&link), None, "{link}");
        }
        assert_eq!(Link::from_sift("sift://pr/acme/../1/comment/7"), None);
    }

    #[test]
    fn reads_all_tabs_or_none() {
        let all = several("sift://prs/acme/web/1+globex/web/2/comment/7").unwrap();
        let names: Vec<String> = all.iter().map(Link::to_string).collect();
        assert_eq!(
            names,
            ["sift://pr/acme/web/1", "sift://pr/globex/web/2/comment/7"]
        );
        assert_eq!(
            serde_json::to_value(&all[1]).unwrap(),
            json!({ "owner": "globex", "repo": "web", "number": 2, "spot": { "kind": "comment", "id": "7" } })
        );
        let many = vec!["acme/web/1"; MOST + 1].join("+");
        for no in ["", "acme/web/1+", "acme/web/1+x", &many] {
            assert_eq!(several(&format!("sift://prs/{no}")), None, "{no}");
        }
        assert_eq!(several("sift://pr/acme/web/1"), None);
    }

    #[test]
    fn finds_what_was_said() {
        let pr = json!({
            "comments": { "nodes": [{ "id": "C", "fullDatabaseId": "7" }] },
            "reviews": { "nodes": [
                { "id": "R", "fullDatabaseId": "5", "bodyText": "Nearly there" },
                { "id": "S", "fullDatabaseId": "6", "bodyText": "" },
            ] },
            "reviewThreads": { "nodes": [{ "id": "T", "path": "src/a.ts", "line": 3, "comments": { "nodes": [
                { "fullDatabaseId": "8", "pullRequestReview": { "fullDatabaseId": "6" } },
                { "fullDatabaseId": "9", "pullRequestReview": { "fullDatabaseId": "10" } },
            ] } }] },
        });
        let id = |s: &str| s.to_string();
        let thread = Some(Place::Thread {
            id: id("T"),
            path: id("src/a.ts"),
            line: Some(3),
        });
        let remark = |s| Some(Place::Remark { id: id(s) });
        assert_eq!(said(&pr, &Spot::Comment { id: id("7") }), remark("C"));
        assert_eq!(said(&pr, &Spot::Review { id: id("5") }), remark("R"));
        assert_eq!(said(&pr, &Spot::Review { id: id("6") }), thread);
        assert_eq!(said(&pr, &Spot::LineComment { id: id("9") }), thread);
        assert_eq!(said(&pr, &Spot::Comment { id: id("9") }), None, "deleted");
    }

    #[test]
    fn finds_a_file_by_the_hash_of_its_path() {
        let pr = PrRef::parse("sift://pr/acme/web/1").unwrap();
        // printf src/a.ts | shasum -a 256
        let spot = Spot::File {
            id: "072fc23b941d05af2383888f292b78e406e0e82a4a3f8ee698113dd9bcc79e5f".into(),
            line: Some(4),
            side: Side::Left,
        };
        let paths = ["src/b.ts".to_string(), "src/a.ts".into()];
        assert_eq!(
            place(&pr, &spot, &paths).unwrap(),
            Some(Place::File {
                path: "src/a.ts".into(),
                line: Some(4),
                side: Side::Left
            })
        );
        assert_eq!(place(&pr, &spot, &paths[..1]).unwrap(), None);
    }
}
