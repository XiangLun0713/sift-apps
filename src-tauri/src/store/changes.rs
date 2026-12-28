//! What each check with GitHub found changed on the PRs in your queue, and up to where each AI was told. GitHub can give
//! it no more, so it is kept for a month.

use super::{Store, doors::said};
use rusqlite::OptionalExtension;
use serde_json::Value;

pub const TABLES: &str = "create table if not exists change (id integer primary key, at integer not null, pr text not null, node text not null, facts text not null);
    create table if not exists told (door text primary key collate nocase, at integer not null)";

/// When Sift began to look for changes.
const START: &str = "changes from";

/// What one check found on one PR.
#[derive(Clone, Debug, PartialEq)]
pub struct Change {
    /// When Sift found it, in seconds. All of one check have the same time, and no other check has it.
    pub at: i64,
    /// As `keyOf` names it.
    pub pr: String,
    /// GitHub's own id.
    pub node: String,
    pub facts: Value,
}

impl Store {
    /// The clock of the database, so that all who read and write go by the same one.
    pub fn now(&self) -> Result<i64, String> {
        let db = self.db();
        db.query_row("select unixepoch()", [], |r| r.get(0))
            .map_err(said)
    }

    /// Remembers that Sift looks from now on, unless it did before.
    pub fn look_for_changes(&self) -> Result<(), String> {
        match self.get(START) {
            Some(_) => Ok(()),
            // What is found in this same second is after it.
            None => self.put(START, &(self.now()? - 1).to_string()),
        }
    }

    pub fn looks_since(&self) -> Option<i64> {
        self.get(START)?.parse().ok()
    }

    /// Adds what one check found. The time is when it is written, so whoever asked before has not seen it.
    pub fn add_changes(&self, found: &[(String, String, Value)]) -> Result<(), String> {
        let mut db = self.db();
        let all = db.transaction().map_err(said)?;
        // A clock that was set back must not put it before what was told already.
        let at: i64 = all
            .query_row(
                "select max(unixepoch(), coalesce(max(at), 0) + 1) from change",
                [],
                |r| r.get(0),
            )
            .map_err(said)?;
        for (pr, node, facts) in found {
            all.execute(
                "insert into change (at, pr, node, facts) values (?, ?, ?, ?)",
                (at, pr, node, facts.to_string()),
            )
            .map_err(said)?;
        }
        all.commit().map_err(said)
    }

    /// Everything found after a time, newest first and always in the same order.
    pub fn changes(&self, after: i64) -> Result<Vec<Change>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached(
                "select at, pr, node, facts from change where at > ? order by at desc, id",
            )
            .map_err(said)?;
        let rows = all
            .query_map([after], |r| {
                let facts: String = r.get(3)?;
                Ok(Change {
                    at: r.get(0)?,
                    pr: r.get(1)?,
                    node: r.get(2)?,
                    facts: serde_json::from_str(&facts).unwrap_or_default(),
                })
            })
            .map_err(said)?;
        rows.collect::<Result<_, _>>().map_err(said)
    }

    /// Up to where this AI was told.
    pub fn told(&self, door: &str) -> Result<Option<i64>, String> {
        self.db()
            .query_row("select at from told where door = ?", [door], |r| r.get(0))
            .optional()
            .map_err(said)
    }

    /// It never goes back, whichever session of the AI asks last.
    pub fn tell(&self, door: &str, at: i64) -> Result<(), String> {
        self.db()
            .execute(
                "insert into told (door, at) values (?, ?) on conflict (door) do update set at = excluded.at where excluded.at > at",
                (door, at),
            )
            .map(|_| ())
            .map_err(said)
    }

    /// Seconds for a time such as `2026-01-02T03:04:05Z`, or nothing when it is no such time.
    pub fn seconds_of(&self, time: &str) -> Option<i64> {
        // The database also takes other words, such as "now", and bare numbers.
        if time.as_bytes().get(4) != Some(&b'-') {
            return None;
        }
        let db = self.db();
        db.query_row("select unixepoch(?)", [time], |r| r.get(0))
            .ok()
            .flatten()
    }

    pub fn time_of(&self, seconds: i64) -> Result<String, String> {
        self.db()
            .query_row(
                "select strftime('%Y-%m-%dT%H:%M:%SZ', ?, 'unixepoch')",
                [seconds],
                |r| r.get(0),
            )
            .map_err(said)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn two_checks_never_share_a_time_and_the_old_ones_are_forgotten() {
        let s = Store::memory();
        let one = |n: u32| vec![(format!("acme/web#{n}"), "P".to_string(), json!({ "n": n }))];
        for n in 1..=3 {
            s.add_changes(&one(n)).unwrap();
        }
        let all = s.changes(0).unwrap();
        let prs: Vec<&str> = all.iter().map(|c| &*c.pr).collect();
        assert_eq!(prs, ["acme/web#3", "acme/web#2", "acme/web#1"]);
        assert_eq!(s.changes(all[1].at).unwrap(), all[..1]);
        s.db()
            .execute("update change set at = at - 40 * 86400 where id < 3", [])
            .unwrap();
        s.forget_older_than(30);
        assert_eq!(s.changes(0).unwrap(), all[..1]);
    }

    #[test]
    fn what_an_ai_was_told_only_goes_forward_and_ends_with_it() {
        let s = Store::memory();
        s.save_door("Codex", &["acme".into()], false).unwrap();
        assert_eq!(s.told("Codex"), Ok(None));
        for (at, now) in [(5, 5), (9, 9), (7, 9)] {
            s.tell("codex", at).unwrap();
            assert_eq!(s.told("Codex"), Ok(Some(now)));
        }
        s.remove_door("Codex").unwrap();
        assert_eq!(s.told("Codex"), Ok(None));
    }

    #[test]
    fn a_time_is_read_back_as_it_was_written() {
        let s = Store::memory();
        let time = "2026-01-02T03:04:05Z";
        assert_eq!(s.time_of(s.seconds_of(time).unwrap()).unwrap(), time);
        assert_eq!(
            s.seconds_of("2026-01-02T11:04:05+08:00"),
            s.seconds_of(time)
        );
        for bad in ["now", "5", "", "yesterday", "2026-99-99"] {
            assert_eq!(s.seconds_of(bad), None, "{bad}");
        }
    }
}
