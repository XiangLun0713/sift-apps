//! Which commit turned a branch red, worked out from the results of its checks alone.

use crate::pr::PrRef;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Verdict {
    Red,
    Green,
    /// Its checks are still running.
    Open,
    /// Nothing ran, or it was stopped halfway because a newer commit came.
    None,
}

impl Verdict {
    fn is_known(self) -> bool {
        matches!(self, Self::Red | Self::Green)
    }
}

/// From the results of all checks on one commit, in GitHub's words.
pub fn verdict<'a>(results: impl Iterator<Item = &'a str>) -> Verdict {
    let (mut open, mut stopped, mut passed) = (false, false, false);
    for r in results {
        match r {
            "FAILURE" | "ERROR" | "TIMED_OUT" | "STARTUP_FAILURE" => return Verdict::Red,
            "QUEUED" | "IN_PROGRESS" | "PENDING" | "EXPECTED" | "REQUESTED" => open = true,
            "CANCELLED" | "STALE" => stopped = true,
            "SUCCESS" | "NEUTRAL" => passed = true,
            // Skipped, or waiting for someone to allow it, such as a release. That says nothing about the code.
            _ => {}
        }
    }
    match (open, stopped, passed) {
        (true, ..) => Verdict::Open,
        (_, true, _) | (_, _, false) => Verdict::None,
        _ => Verdict::Green,
    }
}

/// The branch from its newest commit down.
#[derive(Debug, PartialEq)]
pub struct Line {
    pub commits: Vec<(String, Verdict)>,
    /// Where the merge is.
    pub at: usize,
    /// More commits followed the merge than were asked for.
    pub gap: bool,
}

/// How many commits around the merge are looked at closely.
const NEAR: usize = 12;
const NEWEST: usize = 4;

#[derive(Debug, PartialEq)]
pub enum First {
    Known(State),
    /// These commits must be asked for the name of each check.
    Ask(Vec<String>),
}

/// Most merges are clear from this alone.
pub fn first(line: &Line) -> First {
    let (newer, older) = line.commits.split_at(line.at);
    let nearest = if line.gap {
        None
    } else {
        newer.iter().rposition(|(_, v)| v.is_known())
    };
    let upto = match (older[0].1, nearest) {
        (Verdict::Green, _) => return First::Known(State::Green),
        (Verdict::Open, _) => return First::Known(State::Waiting { running: true }),
        (Verdict::None, None) => return First::Known(State::Waiting { running: false }),
        (Verdict::None, Some(i)) if newer[i].1 == Verdict::Green => {
            return First::Known(State::Green);
        }
        (Verdict::None, Some(i)) if line.at - i > NEAR => {
            return First::Known(State::Waiting { running: false });
        }
        (Verdict::None, Some(i)) => i,
        (Verdict::Red, _) => line.at,
    };
    let known = newer[..upto].iter().filter(|(_, v)| v.is_known());
    let close = line.commits[upto..].iter().take(line.at - upto + NEAR);
    First::Ask(
        (known.take(NEWEST))
            .chain(close)
            .map(|(oid, _)| oid.clone())
            .collect(),
    )
}

/// The PR that brought a commit.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct By {
    pub pr: PrRef,
    pub title: String,
    pub who: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Check {
    /// Empty when there were too many to name.
    pub name: String,
    pub url: String,
}

#[derive(Debug)]
pub struct Named {
    pub oid: String,
    pub by: Option<By>,
    /// By name, with the page of each.
    pub checks: BTreeMap<String, (Verdict, String)>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "is", rename_all = "lowercase")]
pub enum State {
    Waiting {
        running: bool,
    },
    Green,
    /// The checks passed before this merge and fail since.
    Broke {
        checks: Vec<Check>,
        /// False when another commit may be the cause too, or the checks never ran before.
        sure: bool,
        with: Vec<By>,
    },
    /// They failed before this merge already.
    Before {
        checks: Vec<Check>,
        by: Option<By>,
    },
}

/// `all` goes from the newest commit down, and the merge is among them.
pub fn judge(all: &[Named], merge: &str) -> State {
    let waits = State::Waiting { running: false };
    let Some(m) = all.iter().position(|c| c.oid == merge) else {
        return waits;
    };
    let mut names: Vec<&String> = all.iter().flat_map(|c| c.checks.keys()).collect();
    names.sort();
    names.dedup();
    // A PR that was rebased in is several commits, and all of them are the same merge.
    let same = |i: usize, k: usize| {
        let pr = |x: usize| all[x].by.as_ref().map(|b| &b.pr);
        i == k || (pr(i).is_some() && pr(i) == pr(k))
    };
    let (mut ours, mut sure, mut with) = (Vec::new(), true, Vec::new());
    let (mut theirs, mut first) = (Vec::new(), None);
    for name in names {
        let said = |i: usize| all[i].checks.get(name).filter(|(v, _)| v.is_known());
        let red = |i: usize| said(i).is_some_and(|(v, _)| *v == Verdict::Red);
        if !(0..all.len()).find(|i| said(*i).is_some()).is_some_and(red) {
            continue; // It passes again.
        }
        // A merge whose own run was stopped is judged by the next one that ran.
        let Some(from) = (0..=m).rev().find(|i| said(*i).is_some()) else {
            continue; // It has not run since.
        };
        if !red(from) {
            continue; // A later commit broke it.
        }
        let good = (from..all.len()).find(|i| said(*i).is_some() && !red(*i));
        let bad = (from..good.unwrap_or(all.len()))
            .rev()
            .find(|i| red(*i))
            .unwrap_or(from);
        let suspects = bad..good.unwrap_or(bad + 1);
        let check = Check {
            name: name.clone(),
            url: said(from).map(|(_, url)| url.clone()).unwrap_or_default(),
        };
        if suspects.contains(&m) {
            ours.push(check);
            sure &= good.is_some() && suspects.clone().all(|i| same(i, m));
            with.extend(
                suspects
                    .filter(|i| *i != m)
                    .filter_map(|i| all[i].by.clone()),
            );
        } else if bad > m {
            // The one that broke it is named only when it is the only one that can have.
            let one = good.is_some() && suspects.clone().all(|i| same(i, bad));
            first = first.or(all[bad].by.clone().filter(|_| one));
            theirs.push(check);
        }
    }
    let mine = |v: &By| all[m].by.as_ref().is_some_and(|b| b.pr == v.pr);
    let mut others: Vec<By> = Vec::new();
    for b in with {
        if !mine(&b) && !others.contains(&b) {
            others.push(b);
        }
    }
    if !ours.is_empty() {
        State::Broke {
            checks: ours,
            sure,
            with: others,
        }
    } else if !theirs.is_empty() {
        State::Before {
            checks: theirs,
            by: first,
        }
    } else {
        State::Green
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Verdict::{Green, None as Nothing, Open, Red};

    fn by(n: u64) -> By {
        By {
            pr: PrRef {
                owner: "acme".into(),
                repo: "web".into(),
                number: n,
            },
            title: format!("Change {n}"),
            who: "kim".into(),
        }
    }
    /// One commit for each PR number, the newest first.
    fn line(all: &[(u64, &[(&str, Verdict)])]) -> Vec<Named> {
        all.iter()
            .map(|(n, checks)| Named {
                oid: n.to_string(),
                by: Some(by(*n)),
                checks: (checks.iter())
                    .map(|(name, v)| (name.to_string(), (*v, String::new())))
                    .collect(),
            })
            .collect()
    }
    fn names(checks: &[Check]) -> Vec<&str> {
        checks.iter().map(|c| &*c.name).collect()
    }

    #[test]
    fn a_check_that_passed_right_before_names_the_pr_that_broke_it() {
        let all = line(&[
            (23, &[("unit", Red), ("lint", Green)]),
            (22, &[("unit", Red), ("lint", Green)]),
            (21, &[("unit", Green), ("lint", Green)]),
        ]);
        let State::Broke { checks, sure, with } = judge(&all, "22") else {
            panic!()
        };
        assert_eq!((names(&checks), sure, with.len()), (vec!["unit"], true, 0));
        let State::Before { checks, by: first } = judge(&all, "23") else {
            panic!()
        };
        assert_eq!((names(&checks), first), (vec!["unit"], Some(by(22))));
        assert_eq!(judge(&all, "21"), State::Green, "it came before");
    }

    #[test]
    fn a_new_failure_counts_also_when_another_check_was_red_already() {
        let all = line(&[
            (22, &[("unit", Red), ("lint", Red)]),
            (21, &[("unit", Green), ("lint", Red)]),
            (20, &[("unit", Green), ("lint", Green)]),
        ]);
        let State::Broke { checks, .. } = judge(&all, "22") else {
            panic!()
        };
        assert_eq!(names(&checks), ["unit"]);
    }

    #[test]
    fn it_ends_when_the_failed_check_passes_again_and_not_before() {
        let green = line(&[
            (23, &[("unit", Green)]),
            (22, &[("unit", Red)]),
            (21, &[("unit", Green)]),
        ]);
        assert_eq!(judge(&green, "22"), State::Green);
        let other = line(&[
            (23, &[("docs", Green)]),
            (22, &[("unit", Red)]),
            (21, &[("unit", Green)]),
        ]);
        assert!(matches!(judge(&other, "22"), State::Broke { .. }));
    }

    #[test]
    fn a_stopped_run_shares_the_blame() {
        let all = line(&[
            (23, &[("unit", Red)]),
            (22, &[("unit", Nothing)]),
            (21, &[("unit", Green)]),
        ]);
        for (one, other) in [("22", 23), ("23", 22)] {
            let State::Broke { sure, with, .. } = judge(&all, one) else {
                panic!()
            };
            assert_eq!((sure, with), (false, vec![by(other)]));
        }
    }

    #[test]
    fn the_commits_of_one_rebased_pr_are_one_suspect() {
        let mut all = line(&[
            (24, &[("unit", Red)]),
            (23, &[("unit", Red)]),
            (22, &[]),
            (21, &[("unit", Green)]),
        ]);
        all[2].by = Some(by(23));
        let State::Broke { sure, with, .. } = judge(&all, "23") else {
            panic!()
        };
        assert_eq!((sure, with.len()), (true, 0));
        let State::Before { by: first, .. } = judge(&all, "24") else {
            panic!()
        };
        assert_eq!(first, Some(by(23)));
        all[2].by = None;
        let State::Broke { sure, .. } = judge(&all, "23") else {
            panic!()
        };
        assert!(!sure, "someone pushed without a PR");
    }

    #[test]
    fn nobody_is_blamed_when_the_start_is_not_known() {
        let all = line(&[(23, &[("unit", Red)]), (22, &[("unit", Red)])]);
        let State::Before { by, .. } = judge(&all, "23") else {
            panic!()
        };
        assert_eq!(by, None);
        let State::Broke { sure, .. } = judge(&all, "22") else {
            panic!()
        };
        assert!(!sure, "the check has never run before");
    }

    #[test]
    fn the_results_of_a_commit_are_one_verdict() {
        let of = |all: &[&str]| verdict(all.iter().copied());
        assert_eq!(of(&["SUCCESS", "SKIPPED", "WAITING"]), Green);
        assert_eq!(of(&["SUCCESS", "IN_PROGRESS", "FAILURE"]), Red);
        assert_eq!(of(&["SUCCESS", "QUEUED"]), Open);
        assert_eq!(of(&["SUCCESS", "CANCELLED"]), Nothing, "stopped halfway");
        assert_eq!(of(&["SKIPPED"]), Nothing);
        assert_eq!(of(&[]), Nothing);
    }

    #[test]
    fn github_is_asked_for_names_only_when_something_failed() {
        let first = |verdicts: &[Verdict], at: usize, gap: bool| {
            let commits = verdicts.iter().enumerate();
            let commits = commits.map(|(i, v)| (i.to_string(), *v)).collect();
            super::first(&Line { commits, at, gap })
        };
        let waits = |running| First::Known(State::Waiting { running });
        let green = || First::Known(State::Green);
        assert_eq!(first(&[Red, Green], 1, false), green());
        assert_eq!(first(&[Open, Green], 0, false), waits(true));
        assert_eq!(first(&[Nothing, Green], 0, false), waits(false));
        assert_eq!(first(&[Green, Nothing, Green], 1, false), green());
        assert_eq!(first(&[Green, Nothing, Green], 1, true), waits(false));
        let ask = |all: &[&str]| First::Ask(all.iter().map(|s| s.to_string()).collect());
        assert_eq!(first(&[Red, Green], 0, false), ask(&["0", "1"]));
        let stopped = first(&[Red, Open, Red, Nothing, Green], 3, false);
        assert_eq!(stopped, ask(&["0", "2", "3", "4"]));
    }
}
