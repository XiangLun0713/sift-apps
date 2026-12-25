//! What Sift guesses you will decide on a PR. The guess is made from facts about the PR and what you decided before,
//! sealed before you look, and leaves this file only once you have decided. Claude is never asked for it.

use crate::store::Store;
use rusqlite::{Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

pub const TABLE: &str = "create table if not exists guess (pr text not null, code text not null, facts text not null, approve integer not null, sure real not null, looked integer not null default 0, approved integer, decided integer, primary key (pr, code))";

/// The score and the guesses follow your latest decisions, because you change.
const RECENT: u32 = 100;
/// Fewer decisions than this prove nothing.
const ENOUGH: usize = 20;
/// How many decisions a fact needs before it weighs about as much as everything else together.
const SLOW: f64 = 4.0;
/// Facts often say the same thing twice, so each counts for less than it would alone.
const SHARE: f64 = 0.6;
/// What Sift assumes before you have decided anything: approvals, then all decisions.
const START: [(&str, f64, f64); 3] = [("", 2.0, 3.0), ("hold", 0.0, 10.0), ("bug", 0.0, 10.0)];

/// A PR at one version of its code. `looked` is true from the moment you open it, and nothing changes the guess then.
pub struct Seen {
    pub pr: String,
    pub code: String,
    pub facts: Vec<String>,
    pub looked: bool,
    /// Whether what Sift learnt since may change a guess about the same facts. It would move your list while you work,
    /// so that happens once for each start.
    pub renew: bool,
}

/// What may be known of a guess. The guess itself is only in `opened`, which is empty until you have decided.
#[derive(Debug, PartialEq, Serialize)]
pub struct Sealed {
    pub sure: f64,
    pub opened: Option<Opened>,
}
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Opened {
    pub pr: String,
    pub guessed: Decision,
    pub decided: Decision,
}
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Decision {
    Approve,
    Comment,
}
impl Decision {
    const fn of(approve: bool) -> Self {
        if approve {
            Self::Approve
        } else {
            Self::Comment
        }
    }
}

/// How the guesses did, newest first. `always` is how often always guessing "approve" would have been right.
#[derive(Debug, PartialEq, Serialize)]
pub struct Score {
    pub last: Vec<Opened>,
    pub right: usize,
    pub always: usize,
    pub enough: usize,
    /// Only a guess that beats "always approve" may order your list.
    pub beats: bool,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Guesses {
    pub sealed: BTreeMap<String, Sealed>,
    pub score: Score,
}

/// How often you approved, for each fact and, under the empty name, for everything.
struct Habits(HashMap<String, (f64, f64)>);

impl Habits {
    fn of(decided: &[(Vec<String>, bool)]) -> Self {
        let mut all: HashMap<String, (f64, f64)> = START
            .iter()
            .map(|(fact, yes, n)| ((*fact).to_string(), (*yes, *n)))
            .collect();
        for (facts, approved) in decided {
            let whole = String::new();
            for fact in facts.iter().chain([&whole]) {
                let seen = all.entry(fact.clone()).or_default();
                seen.0 += f64::from(u8::from(*approved));
                seen.1 += 1.0;
            }
        }
        Self(all)
    }

    /// How likely it is that you approve a PR with these facts.
    fn approve(&self, facts: &[String]) -> f64 {
        let odds = |p: f64| (p / (1.0 - p)).ln();
        let (yes, n) = self.0[""];
        // Never quite certain, also when you have approved everything so far.
        let usual = (yes / n).clamp(0.02, 0.98);
        let more = facts.iter().filter_map(|f| self.0.get(f)).map(|(yes, n)| {
            let here = SLOW.mul_add(usual, *yes) / (n + SLOW);
            odds(here) - odds(usual)
        });
        let sum = SHARE.mul_add(more.sum::<f64>(), odds(usual));
        1.0 / (1.0 + (-sum).exp())
    }
}

fn decided(db: &Connection) -> rusqlite::Result<Vec<(Vec<String>, bool)>> {
    db.prepare("select facts, approved from guess where decided is not null order by decided desc, rowid desc limit ?")?
        .query_map([RECENT], |r| {
            let facts: String = r.get(0)?;
            Ok((serde_json::from_str(&facts).unwrap_or_default(), r.get(1)?))
        })?
        .collect()
}

fn score(db: &Connection) -> rusqlite::Result<Score> {
    let last: Vec<Opened> = db
        .prepare("select pr, approve, approved from guess where decided is not null order by decided desc, rowid desc limit ?")?
        .query_map([RECENT], |r| {
            Ok(Opened {
                pr: r.get(0)?,
                guessed: Decision::of(r.get(1)?),
                decided: Decision::of(r.get(2)?),
            })
        })?
        .collect::<Result<_, _>>()?;
    let right = last.iter().filter(|o| o.guessed == o.decided).count();
    let always = (last.iter())
        .filter(|o| o.decided == Decision::Approve)
        .count();
    Ok(Score {
        right,
        always,
        enough: ENOUGH,
        beats: last.len() >= ENOUGH && right > always,
        last,
    })
}

/// Makes or renews the guess about one PR, unless you have opened it.
fn guess(db: &Transaction, habits: &Habits, seen: &Seen) -> rusqlite::Result<()> {
    let p = habits.approve(&seen.facts);
    let facts = serde_json::to_string(&seen.facts).unwrap_or_default();
    let approve = p >= 0.5;
    let sure = if approve { p } else { 1.0 - p };
    // Opening a PR seals the guess that was there, so what you do on it never reaches the guess.
    db.execute(
        "insert into guess (pr, code, facts, approve, sure, looked) values (?1, ?2, ?3, ?4, ?5, ?6)
        on conflict (pr, code) do update set
            facts = iif(?6, facts, ?3), approve = iif(?6, approve, ?4), sure = iif(?6, sure, ?5), looked = ?6
        where not looked and decided is null and (?6 or ?7 or facts is not ?3)",
        (
            &seen.pr,
            &seen.code,
            facts,
            approve,
            sure,
            seen.looked,
            seen.renew,
        ),
    )?;
    Ok(())
}

fn sealed(db: &Connection, seen: &Seen) -> rusqlite::Result<Sealed> {
    db.query_row(
        "select sure, approve, approved from guess where pr = ? and code = ?",
        [&seen.pr, &seen.code],
        |r| {
            let decided: Option<bool> = r.get(2)?;
            let guessed = Decision::of(r.get(1)?);
            Ok(Sealed {
                sure: r.get(0)?,
                opened: decided.map(|d| Opened {
                    pr: seen.pr.clone(),
                    guessed,
                    decided: Decision::of(d),
                }),
            })
        },
    )
}

/// Guesses about the PRs you have not opened yet, and says how sure each guess is.
pub fn guesses(store: &Store, seen: &[Seen]) -> Result<Guesses, String> {
    let run = || -> rusqlite::Result<Guesses> {
        let mut db = store.db();
        let all = db.transaction()?;
        let habits = Habits::of(&decided(&all)?);
        for s in seen {
            guess(&all, &habits, s)?;
        }
        all.commit()?;
        let sealed = seen
            .iter()
            .map(|s| Ok((s.pr.clone(), sealed(&db, s)?)))
            .collect::<rusqlite::Result<_>>()?;
        Ok(Guesses {
            sealed,
            score: score(&db)?,
        })
    };
    run().map_err(|e| e.to_string())
}

/// Notes what you decided and opens the guess. The first decision on a version counts, because the guess is open then.
/// Without a sealed guess there is nothing to open.
pub fn decide(
    store: &Store,
    pr: &str,
    code: &str,
    decision: Decision,
) -> Result<Option<Opened>, String> {
    let run = || -> rusqlite::Result<Option<Opened>> {
        let db = store.db();
        let changed = db.execute(
            "update guess set approved = ?, decided = unixepoch('subsec') * 1000, looked = 1 where pr = ? and code = ? and decided is null",
            (decision == Decision::Approve, pr, code),
        )?;
        if changed == 0 {
            return Ok(None);
        }
        db.query_row(
            "select approve from guess where pr = ? and code = ?",
            [pr, code],
            |r| {
                Ok(Opened {
                    pr: pr.into(),
                    guessed: Decision::of(r.get(0)?),
                    decided: decision,
                })
            },
        )
        .optional()
    };
    run().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use Decision::{Approve, Comment};

    fn seen(pr: &str, facts: &[&str], looked: bool) -> Seen {
        Seen {
            pr: pr.into(),
            code: "one".into(),
            facts: facts.iter().map(|f| (*f).into()).collect(),
            looked,
            renew: false,
        }
    }

    /// Lets Sift guess about a PR, and then decides.
    fn review(store: &Store, pr: &str, facts: &[&str], decision: Decision) -> Opened {
        guesses(store, &[seen(pr, facts, true)]).unwrap();
        decide(store, pr, "one", decision).unwrap().unwrap()
    }

    #[test]
    fn the_guess_stays_shut_until_you_decide() {
        let store = Store::memory();
        let all = [seen("a#1", &["hold"], true), seen("a#2", &[], false)];
        let before = guesses(&store, &all).unwrap();
        assert!(before.sealed.values().all(|s| s.opened.is_none()));
        // Which way it goes cannot be told from how sure it is either.
        assert!(before.sealed.values().all(|s| s.sure >= 0.5));
        assert!(before.score.last.is_empty());
        let words = serde_json::to_string(&before).unwrap();
        assert!(
            !words.contains("guessed") && !words.contains("approve\""),
            "{words}"
        );
        let opened = decide(&store, "a#1", "one", Comment).unwrap();
        assert_eq!(opened.unwrap().guessed, Comment);
        let after = guesses(&store, &all).unwrap();
        assert!(after.sealed["a#1"].opened.is_some() && after.sealed["a#2"].opened.is_none());
    }

    #[test]
    fn nothing_changes_a_guess_once_you_have_opened_the_pr() {
        let store = Store::memory();
        let at = |facts: &[&str], looked| {
            guesses(&store, &[seen("a#1", facts, looked)])
                .unwrap()
                .sealed["a#1"]
                .sure
        };
        let first = at(&[], false);
        let held = at(&["hold"], false);
        assert!((first - held).abs() > 0.01);
        for looked in [true, true, false] {
            assert!((at(&[], looked) - held).abs() < 1e-9);
        }
        assert_eq!(
            decide(&store, "a#1", "one", Approve)
                .unwrap()
                .unwrap()
                .guessed,
            Comment
        );
    }

    #[test]
    fn what_sift_learns_moves_nothing_until_the_next_start() {
        let store = Store::memory();
        let mut later = seen("a#1", &["risk:high"], false);
        let sure = |s: &Seen| guesses(&store, std::slice::from_ref(s)).unwrap().sealed["a#1"].sure;
        let first = sure(&later);
        for i in 10..20 {
            review(&store, &format!("a#{i}"), &["risk:high"], Comment);
        }
        assert!((sure(&later) - first).abs() < 1e-9);
        later.renew = true;
        assert!((sure(&later) - first).abs() > 0.01);
    }

    #[test]
    fn only_the_first_decision_on_a_version_counts() {
        let store = Store::memory();
        review(&store, "a#1", &[], Comment);
        assert_eq!(decide(&store, "a#1", "one", Approve), Ok(None));
        assert_eq!(decide(&store, "a#1", "two", Approve), Ok(None));
        let score = guesses(&store, &[]).unwrap().score;
        assert_eq!((score.last.len(), score.last[0].decided), (1, Comment));
    }

    #[test]
    fn it_learns_what_you_comment_on_and_beats_always_approve() {
        let store = Store::memory();
        for i in 0..30 {
            let (facts, decision): (&[&str], _) = if i % 3 == 0 {
                (&["risk:high"], Comment)
            } else {
                (&["risk:low"], Approve)
            };
            review(&store, &format!("a#{i}"), facts, decision);
        }
        assert_eq!(
            review(&store, "a#90", &["risk:high"], Comment).guessed,
            Comment
        );
        assert_eq!(
            review(&store, "a#91", &["risk:low"], Approve).guessed,
            Approve
        );
        let score = guesses(&store, &[]).unwrap().score;
        assert!(score.right > score.always && score.beats, "{score:?}");
    }

    #[test]
    fn a_guess_that_is_no_better_than_always_approve_says_so() {
        let store = Store::memory();
        for i in 0..40 {
            review(&store, &format!("a#{i}"), &["risk:low"], Approve);
        }
        let score = guesses(&store, &[]).unwrap().score;
        assert_eq!((score.right, score.always, score.beats), (40, 40, false));
    }

    #[test]
    fn a_few_lucky_guesses_do_not_order_the_list() {
        let store = Store::memory();
        for i in 0..5 {
            review(&store, &format!("a#{i}"), &["hold"], Comment);
        }
        let score = guesses(&store, &[]).unwrap().score;
        assert!(score.right > score.always && !score.beats);
    }

    #[test]
    fn guesses_outlive_the_pr() {
        let store = Store::memory();
        review(&store, "a#1", &[], Approve);
        store.forget_older_than(0);
        assert_eq!(guesses(&store, &[]).unwrap().score.last.len(), 1);
    }
}
