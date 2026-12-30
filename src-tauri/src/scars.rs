//! Which of your approvals came back. Thirty days after a PR you approved was merged, Sift asks GitHub once whether a
//! later PR undid it or fixed it. Only a PR that names the one you approved can be seen. Claude is not asked.

use crate::{
    github,
    pr::{PrRef, is_name},
    store::{DAY, LATER, Store},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::{SystemTime, UNIX_EPOCH};

/// One question to GitHub for each, so a long list is spread over several checks.
const AT_ONCE: usize = 10;
/// A PR that is still open is looked at again after this long.
const AGAIN: i64 = 7 * DAY;
/// A PR that is not merged this long after your approval is left alone.
const GIVE_UP: i64 = 180 * DAY;

const QUERY: &str = "query($owner:String!,$repo:String!,$n:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$n){title state mergedAt timelineItems(last:100,itemTypes:[CROSS_REFERENCED_EVENT]){nodes{... on CrossReferencedEvent{source{... on PullRequest{number title body mergedAt repository{name owner{login}}}}}}}}}}";

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum How {
    Undid,
    Fixed,
}

/// A later PR that undid or fixed the one you approved.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
struct Later {
    pr: PrRef,
    title: String,
    how: How,
    days: i64,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
struct Found {
    title: String,
    merged: i64,
    by: Vec<Later>,
}

#[derive(Debug, PartialEq)]
enum Look {
    /// Not yet, look again at this time.
    At(i64),
    /// It was never merged.
    Never,
    Done(Found),
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

pub fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

/// The time GitHub writes as `2026-05-06T07:08:09Z`, in seconds since 1970.
fn seconds(text: &str) -> Option<i64> {
    let part = |from: usize, to: usize| text.get(from..to)?.parse::<i64>().ok();
    let (year, month, day) = (part(0, 4)?, part(5, 7)?, part(8, 10)?);
    // Years that start in March, so that the leap day is the last one.
    let (y, m) = if month > 2 {
        (year, month - 3)
    } else {
        (year - 1, month + 9)
    };
    let days = 365 * y + y / 4 - y / 100 + y / 400 + (153 * m + 2) / 5 + day - 719_469;
    Some(days * DAY + part(11, 13)? * 3600 + part(14, 16)? * 60 + part(17, 19)?)
}

/// Reads the name that `keyOf` gives a PR.
fn named(key: &str) -> Option<PrRef> {
    let (repo, number) = key.split_once('#')?;
    let (owner, repo) = repo.split_once('/')?;
    (is_name(owner) && is_name(repo)).then_some(PrRef {
        owner: owner.into(),
        repo: repo.into(),
        number: number.parse().ok()?,
    })
}

/// GitHub's own button writes `Reverts acme/web#12`. Another number that starts the same does not count.
fn says_it_undoes(body: &str, pr: &PrRef) -> bool {
    let body = body.to_lowercase();
    let full = format!("{}/{}#{}", pr.owner, pr.repo, pr.number).to_lowercase();
    [full, format!("#{}", pr.number)].iter().any(|name| {
        let said = format!("reverts {name}");
        body.match_indices(&said)
            .any(|(at, _)| !body[at + said.len()..].starts_with(|c: char| c.is_ascii_digit()))
    })
}

pub fn is_a_fix(title: &str) -> bool {
    let first = title.trim_start_matches(|c: char| !c.is_alphanumeric());
    let word = first.split(|c: char| !c.is_alphanumeric()).next();
    let word = word.unwrap_or_default().to_lowercase();
    ["fix", "fixes", "fixed", "hotfix", "bugfix"].contains(&&*word)
}

/// What one answer of GitHub means for a PR you approved.
fn judge(
    pr: &PrRef,
    approved: i64,
    answer: &Value,
    has: impl Fn(&PrRef) -> bool,
    now: i64,
) -> Look {
    let it = &answer["data"]["repository"]["pullRequest"];
    let Some(merged) = seconds(s(&it["mergedAt"])) else {
        let over = s(&it["state"]) == "CLOSED" || now >= approved + GIVE_UP;
        return if over {
            Look::Never
        } else {
            Look::At(now + AGAIN)
        };
    };
    if now < merged + LATER {
        return Look::At(merged + LATER);
    }
    let mut by: Vec<Later> = Vec::new();
    let named = it["timelineItems"]["nodes"].as_array();
    for later in named.into_iter().flatten().map(|n| &n["source"]) {
        let from = PrRef {
            owner: s(&later["repository"]["owner"]["login"]).into(),
            repo: s(&later["repository"]["name"]).into(),
            number: later["number"].as_u64().unwrap_or(0),
        };
        let (Some(at), true) = (seconds(s(&later["mergedAt"])), has(&from)) else {
            continue;
        };
        let same_repo = from.owner == pr.owner && from.repo == pr.repo;
        let how = if says_it_undoes(s(&later["body"]), pr) && same_repo {
            How::Undid
        } else if is_a_fix(s(&later["title"])) {
            How::Fixed
        } else {
            continue;
        };
        if at >= merged && from != *pr && !by.iter().any(|b| b.pr == from) {
            by.push(Later {
                pr: from,
                title: s(&later["title"]).into(),
                how,
                days: (at - merged) / DAY,
            });
        }
    }
    by.sort_by_key(|b| b.days);
    Look::Done(Found {
        title: s(&it["title"]).into(),
        merged,
        by,
    })
}

pub fn ask(pr: &PrRef) -> Result<Value, String> {
    let number = pr.number.to_string();
    github::graphql(
        QUERY,
        &[("owner", &pr.owner), ("repo", &pr.repo), ("n", &number)],
    )
}

/// Looks at the few that are due, and gives how many. A PR of a repository you took off your list waits until it is back.
pub fn round(
    store: &Store,
    has: impl Fn(&PrRef) -> bool,
    now: i64,
    ask: impl Fn(&PrRef) -> Result<Value, String>,
) -> Result<usize, String> {
    store.note_approvals()?;
    let due = store.due(now)?.into_iter();
    let due = due.filter_map(|d| named(&d.pr).filter(|p| has(p)).map(|p| (p, d)));
    let mut looked = 0;
    for (pr, d) in due.take(AT_ONCE) {
        let look = match ask(&pr) {
            Ok(answer) => judge(&pr, d.approved, &answer, &has, now),
            // Offline, or a PR that is gone. The others still get their turn.
            Err(_) if now >= d.approved + GIVE_UP => Look::Never,
            Err(_) => Look::At(now + DAY),
        };
        match look {
            Look::At(next) => store.looked(&d.pr, Some(next), None)?,
            Look::Never => store.looked(&d.pr, None, None)?,
            Look::Done(found) => {
                let found = serde_json::to_string(&found).map_err(|e| e.to_string())?;
                store.looked(&d.pr, None, Some(&found))?;
            }
        }
        looked += 1;
    }
    Ok(looked)
}

#[derive(Debug, PartialEq, Serialize)]
struct Back {
    pr: PrRef,
    #[serde(flatten)]
    found: Found,
}

/// `looked` counts the merged PRs whose thirty days are over, and `waiting` the ones still to come.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Page {
    back: Vec<Back>,
    looked: usize,
    waiting: usize,
}

pub fn page(store: &Store, has: impl Fn(&PrRef) -> bool) -> Result<Page, String> {
    store.note_approvals()?;
    let mut page = Page::default();
    for (key, found) in store.looked_back()? {
        let Some(pr) = named(&key).filter(|p| has(p)) else {
            continue;
        };
        let Some(mut found) = found.and_then(|f| serde_json::from_str::<Found>(&f).ok()) else {
            page.waiting += 1;
            continue;
        };
        // It was allowed when it was found, which can be long ago.
        found.by.retain(|b| has(&b.pr));
        page.looked += 1;
        if !found.by.is_empty() {
            page.back.push(Back { pr, found });
        }
    }
    Ok(page)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const MERGED: &str = "2026-03-01T10:00:00Z";

    fn web(number: u64) -> PrRef {
        named(&format!("acme/web#{number}")).unwrap()
    }

    fn later(owner: &str, number: u64, title: &str, body: &str, merged: Option<&str>) -> Value {
        json!({ "source": { "number": number, "title": title, "body": body, "mergedAt": merged,
            "repository": { "name": "web", "owner": { "login": owner } } } })
    }

    fn answer(state: &str, merged: Option<&str>, named: &[Value]) -> Value {
        json!({ "data": { "repository": { "pullRequest": { "title": "Change sign-in", "state": state,
            "mergedAt": merged, "timelineItems": { "nodes": named } } } } })
    }

    fn yours(pr: &PrRef) -> bool {
        pr.owner == "acme"
    }

    #[test]
    fn reads_the_times_github_writes() {
        assert_eq!(seconds("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(seconds("2024-02-29T23:59:59Z"), Some(1_709_251_199));
        assert_eq!(seconds("2026-03-01T10:00:00Z"), Some(1_772_359_200));
        assert_eq!(seconds(""), None);
    }

    #[test]
    fn only_a_merged_pr_that_undid_or_fixed_it_counts() {
        let at = Some("2026-03-04T10:00:00Z");
        let named = [
            later(
                "acme",
                20,
                "Revert \"Change sign-in\"",
                "Reverts acme/web#12",
                at,
            ),
            later(
                "acme",
                21,
                "fix(auth): keep the session",
                "Broken by #12",
                at,
            ),
            later("acme", 22, "Fix the other one", "After #12", None),
            later("acme", 23, "Build on sign-in", "Follows #12", at),
            later("globex", 24, "fix: a copy", "acme/web#12", at),
            later("acme", 25, "Revert the rest", "Reverts #123", at),
            json!({ "source": {} }),
        ];
        let now = seconds(MERGED).unwrap() + LATER;
        let look = judge(
            &web(12),
            0,
            &answer("MERGED", Some(MERGED), &named),
            yours,
            now,
        );
        let Look::Done(found) = look else {
            panic!("{look:?}")
        };
        let by: Vec<_> = found
            .by
            .iter()
            .map(|b| (b.pr.number, &b.how, b.days))
            .collect();
        assert_eq!(by, [(20, &How::Undid, 3), (21, &How::Fixed, 3)]);
    }

    #[test]
    fn it_waits_thirty_days_after_the_merge_and_not_after_the_approval() {
        let merged = seconds(MERGED).unwrap();
        let look =
            |state, at, now| judge(&web(12), merged - DAY, &answer(state, at, &[]), yours, now);
        let soon = merged + LATER - 1;
        assert_eq!(look("MERGED", Some(MERGED), soon), Look::At(merged + LATER));
        assert_eq!(look("OPEN", None, soon), Look::At(soon + AGAIN));
        assert_eq!(look("CLOSED", None, soon), Look::Never);
        assert_eq!(look("OPEN", None, merged + GIVE_UP), Look::Never);
    }

    #[test]
    fn each_approval_is_looked_at_once_and_its_result_is_never_forgotten() {
        let store = Store::memory();
        for pr in ["acme/web#1", "acme/web#2", "acme/web#3", "globex/web#4"] {
            store.mark(pr, "abc", &[("approve", None)]).unwrap();
        }
        store.mark("acme/web#5", "abc", &[("drop", None)]).unwrap();
        let ask = |pr: &PrRef| match pr.number {
            1 => {
                let fix = later("acme", 9, "Fix it", "#1", Some("2026-03-01T11:00:00Z"));
                Ok(answer("MERGED", Some(MERGED), &[fix]))
            }
            2 => Ok(answer("CLOSED", None, &[])),
            3 => Err("offline".into()),
            n => panic!("asked about {n}"),
        };
        assert_eq!(round(&store, yours, now(), ask).unwrap(), 0);
        let then = now() + LATER + 1;
        assert_eq!(round(&store, yours, then, ask).unwrap(), 3);
        assert_eq!(round(&store, yours, then, ask).unwrap(), 0);
        store.forget_older_than(0);
        let seen = page(&store, yours).unwrap();
        assert_eq!((seen.looked, seen.waiting), (1, 1));
        assert_eq!(seen.back[0].pr, web(1));
        assert_eq!(seen.back[0].found.by[0].days, 0);
        // The one that fixed it is stored, and its repository was taken off the list since.
        let seen = page(&store, |pr| yours(pr) && pr.number != 9).unwrap();
        assert_eq!((seen.looked, seen.back.len()), (1, 0));
        assert_eq!(round(&store, yours, then + DAY, ask).unwrap(), 1);
    }

    /// `SIFT_PR=owner/repo/1 cargo test looks_back_at_a_real_pr -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn looks_back_at_a_real_pr() {
        let pr = PrRef::parse(&format!("sift://pr/{}", std::env::var("SIFT_PR").unwrap())).unwrap();
        println!("{:#?}", judge(&pr, 0, &ask(&pr).unwrap(), |_| true, now()));
    }
}
