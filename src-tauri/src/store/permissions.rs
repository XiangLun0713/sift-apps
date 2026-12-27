//! What an AI wants your yes for before it goes on, such as running a command. Your answer is passed on once.

use super::{Store, doors::said};
use rusqlite::OptionalExtension;
use serde::Serialize;

/// `at` is when the AI last asked, or when you answered.
pub const TABLE: &str = "create table if not exists permission (id integer primary key, at integer not null default (unixepoch()), door text not null collate nocase, what text not null, exactly text not null, why text not null, state text not null default 'waiting')";

/// How many questions of one AI may wait at the same time.
const MOST: i64 = 5;
/// An AI that waits asks again and again. After this many seconds without it, nobody is waiting any more, and an answer
/// that was not fetched no longer counts.
const STALE: i64 = 3600;

#[derive(Debug, PartialEq)]
pub enum Answer {
    Yes,
    No,
    Waiting,
}

#[derive(Debug, Serialize)]
pub struct Permission {
    pub id: i64,
    pub door: String,
    pub what: String,
    pub exactly: String,
    pub why: String,
}

impl Store {
    /// Asks, or looks whether the same question has its answer. An answer is used up by reading it.
    pub fn raise(
        &self,
        door: &str,
        what: &str,
        exactly: &str,
        why: &str,
    ) -> Result<Answer, String> {
        let mut db = self.db();
        let all = db.transaction().map_err(said)?;
        all.execute("delete from permission where at < unixepoch() - ?", [STALE])
            .map_err(said)?;
        // The reason may be worded anew. What is done may not.
        let known: Option<(i64, String)> = all
            .query_row(
                "select id, state from permission where door = ? and what = ? and exactly = ?",
                (door, what, exactly),
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(said)?;
        let answer = match known {
            Some((id, state)) if state != "waiting" => {
                all.execute("delete from permission where id = ?", [id])
                    .map_err(said)?;
                if state == "yes" {
                    Answer::Yes
                } else {
                    Answer::No
                }
            }
            Some((id, _)) => {
                all.execute(
                    "update permission set at = unixepoch() where id = ? and at < unixepoch() - 60",
                    [id],
                )
                .map_err(said)?;
                Answer::Waiting
            }
            None => {
                let waiting: i64 = all
                    .query_row(
                        "select count(*) from permission where door = ? and state = 'waiting'",
                        [door],
                        |r| r.get(0),
                    )
                    .map_err(said)?;
                if waiting >= MOST {
                    return Err(format!(
                        "{MOST} of your questions are waiting already. Ask one of those again"
                    ));
                }
                all.execute(
                    "insert into permission (door, what, exactly, why) values (?, ?, ?, ?)",
                    [door, what, exactly, why],
                )
                .map_err(said)?;
                Answer::Waiting
            }
        };
        all.commit().map_err(said)?;
        Ok(answer)
    }

    pub fn permissions(&self) -> Result<Vec<Permission>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached("select id, door, what, exactly, why from permission where state = 'waiting' and at >= unixepoch() - ? order by id")
            .map_err(said)?;
        let rows = all
            .query_map([STALE], |r| {
                Ok(Permission {
                    id: r.get(0)?,
                    door: r.get(1)?,
                    what: r.get(2)?,
                    exactly: r.get(3)?,
                    why: r.get(4)?,
                })
            })
            .map_err(said)?;
        rows.collect::<Result<_, _>>().map_err(said)
    }

    /// False when it was no longer waiting.
    pub fn answer(&self, id: i64, yes: bool) -> Result<bool, String> {
        self.db()
            .execute(
                "update permission set state = ?, at = unixepoch() where id = ? and state = 'waiting'",
                (if yes { "yes" } else { "no" }, id),
            )
            .map(|n| n > 0)
            .map_err(said)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ask(s: &Store, door: &str, exactly: &str) -> Result<Answer, String> {
        s.raise(door, "Run it", exactly, "Because")
    }

    #[test]
    fn a_yes_is_for_that_ai_and_those_words_only() {
        let s = Store::memory();
        assert_eq!(ask(&s, "Codex", "ls"), Ok(Answer::Waiting));
        let id = s.permissions().unwrap()[0].id;
        assert_eq!(s.answer(id, true), Ok(true));
        assert_eq!(s.answer(id, false), Ok(false));
        assert_eq!(ask(&s, "Codex", "ls -a"), Ok(Answer::Waiting));
        assert_eq!(ask(&s, "Other", "ls"), Ok(Answer::Waiting));
        assert_eq!(ask(&s, "Codex", "ls"), Ok(Answer::Yes));
        assert_eq!(ask(&s, "Codex", "ls"), Ok(Answer::Waiting));
    }

    #[test]
    fn an_old_answer_no_longer_counts() {
        let s = Store::memory();
        ask(&s, "Codex", "ls").unwrap();
        s.answer(s.permissions().unwrap()[0].id, true).unwrap();
        s.db()
            .execute("update permission set at = at - ?", [STALE + 5])
            .unwrap();
        assert_eq!(ask(&s, "Codex", "ls"), Ok(Answer::Waiting));
    }

    #[test]
    fn a_few_questions_at_a_time() {
        let s = Store::memory();
        for n in 0..MOST {
            ask(&s, "Codex", &n.to_string()).unwrap();
        }
        assert!(ask(&s, "Codex", "more").is_err());
        assert_eq!(ask(&s, "Codex", "0"), Ok(Answer::Waiting));
        assert_eq!(s.permissions().unwrap().len(), MOST as usize);
    }
}
