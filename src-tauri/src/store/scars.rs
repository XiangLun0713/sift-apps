//! When to look back at each PR you approved, and what was found. A small record of its own, because everything else
//! about a closed PR is forgotten after a month.

use super::Store;

pub const DAY: i64 = 86_400;
/// How long a merged change gets to show what is wrong with it.
pub const LATER: i64 = 30 * DAY;

/// One PR to look at, as `keyOf` names it, and when you approved it first.
#[derive(Debug, PartialEq)]
pub struct Due {
    pub pr: String,
    pub approved: i64,
}

impl Store {
    /// Takes in what you approved since the last time.
    pub fn note_approvals(&self) -> Result<(), String> {
        self.db()
            .execute(
                "insert or ignore into scar (pr, approved, next) select pr, min(at), min(at) + ? from mark where what = 'approve' group by pr",
                [LATER],
            )
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    pub fn due(&self, now: i64) -> Result<Vec<Due>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached("select pr, approved from scar where next <= ? order by next, pr")
            .map_err(|e| e.to_string())?;
        let rows = all.query_map([now], |r| {
            Ok(Due {
                pr: r.get(0)?,
                approved: r.get(1)?,
            })
        });
        rows.and_then(Iterator::collect).map_err(|e| e.to_string())
    }

    /// Without a time, it is never looked at again. `found` is JSON, and stays empty for a PR that never went in.
    pub fn looked(&self, pr: &str, next: Option<i64>, found: Option<&str>) -> Result<(), String> {
        self.db()
            .execute(
                "update scar set next = ?, found = ? where pr = ?",
                (next, found, pr),
            )
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    /// Every PR that still waits or was looked at, with what was found.
    pub fn looked_back(&self) -> Result<Vec<(String, Option<String>)>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached("select pr, found from scar where next is not null or found is not null order by approved desc")
            .map_err(|e| e.to_string())?;
        let rows = all.query_map([], |r| Ok((r.get(0)?, r.get(1)?)));
        rows.and_then(Iterator::collect).map_err(|e| e.to_string())
    }
}
