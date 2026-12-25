//! What is remembered about phones: which are paired, and what they answered.

use crate::store::Store;
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};

/// `key` is only a hash, so the database cannot be used to pose as a phone. An answer stays for a while after the window
/// took it, because a phone that missed the reply hands it in again.
pub const TABLES: &str = "
    create table if not exists phone (id integer primary key autoincrement, name text not null, key text not null unique, paired integer not null default (unixepoch()), seen integer, gone integer);
    create table if not exists phone_answer (id text primary key, at integer not null default (unixepoch()), pr text not null, code text not null, question text not null, say text not null, text text not null, taken integer not null default 0)";

const KEPT_DAYS: u32 = 60;
/// How long the port stays open for an unpaired phone, so that it hears that it must delete what it holds.
const TOLD_DAYS: u32 = 30;

#[derive(Debug, PartialEq, Serialize)]
pub struct Paired {
    pub id: i64,
    pub name: String,
    /// In seconds. `seen` is when it last fetched the queue.
    pub paired: i64,
    pub seen: Option<i64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Say {
    Fine,
    Ask,
}
/// An answer to one question, on one version of the code. There is no other kind, so a phone cannot ask for more.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Answer {
    /// Made up by the phone, so that the same answer never counts twice.
    pub id: String,
    pub pr: String,
    pub commit: String,
    pub question: String,
    pub say: Say,
    /// Your own words, for a question that came without a comment.
    #[serde(default)]
    pub text: String,
}

impl Store {
    pub fn phones(&self) -> Result<Vec<Paired>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached(
                "select id, name, paired, seen from phone where gone is null order by id",
            )
            .map_err(|e| e.to_string())?;
        let rows = all.query_map([], |r| {
            Ok(Paired {
                id: r.get(0)?,
                name: r.get(1)?,
                paired: r.get(2)?,
                seen: r.get(3)?,
            })
        });
        rows.and_then(Iterator::collect).map_err(|e| e.to_string())
    }

    pub fn pair_phone(&self, name: &str, key: &str) -> Result<(), String> {
        self.db()
            .execute("insert into phone (name, key) values (?, ?)", [name, key])
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    pub fn phone_with(&self, key: &str) -> Option<i64> {
        self.db()
            .query_row(
                "select id from phone where key = ? and gone is null",
                [key],
                |r| r.get(0),
            )
            .optional()
            .ok()
            .flatten()
    }

    pub fn saw_phone(&self, id: i64) {
        let _ = self
            .db()
            .execute("update phone set seen = unixepoch() where id = ?", [id]);
    }

    /// Its key stops working at once. The row stays until the phone was told.
    pub fn unpair_phone(&self, id: i64) -> Result<(), String> {
        self.db()
            .execute("update phone set gone = unixepoch() where id = ?", [id])
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    /// True for an unpaired phone, once.
    pub fn told_phone(&self, key: &str) -> bool {
        self.db()
            .execute(
                "delete from phone where key = ? and gone is not null",
                [key],
            )
            .is_ok_and(|n| n > 0)
    }

    /// Whether any phone still has a reason to come here.
    pub fn expects_phones(&self) -> bool {
        self.db()
            .query_row(
                "select exists (select 1 from phone where gone is null or gone > unixepoch() - ? * 86400)",
                [TOLD_DAYS],
                |r| r.get(0),
            )
            .unwrap_or(false)
    }

    /// All or none, so that the phone knows what it can let go of. One that is here already stays as it is.
    pub fn keep_answers(&self, answers: &[Answer]) -> Result<(), String> {
        let mut db = self.db();
        let all = db.transaction().map_err(|e| e.to_string())?;
        for a in answers {
            let say = match a.say {
                Say::Fine => "fine",
                Say::Ask => "ask",
            };
            all.execute(
                "insert or ignore into phone_answer (id, pr, code, question, say, text) values (?, ?, ?, ?, ?, ?)",
                [&a.id, &a.pr, &a.commit, &a.question, say, &a.text],
            )
            .map_err(|e| e.to_string())?;
        }
        all.commit().map_err(|e| e.to_string())
    }

    /// Those the window has not taken yet, oldest first.
    pub fn new_answers(&self) -> Result<Vec<Answer>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached("select id, pr, code, question, say, text from phone_answer where taken = 0 order by rowid")
            .map_err(|e| e.to_string())?;
        let rows = all.query_map([], |r| {
            Ok(Answer {
                id: r.get(0)?,
                pr: r.get(1)?,
                commit: r.get(2)?,
                question: r.get(3)?,
                say: if r.get::<_, String>(4)? == "ask" {
                    Say::Ask
                } else {
                    Say::Fine
                },
                text: r.get(5)?,
            })
        });
        rows.and_then(Iterator::collect).map_err(|e| e.to_string())
    }

    pub fn took_answers(&self, ids: &[String]) -> Result<(), String> {
        let mut db = self.db();
        let all = db.transaction().map_err(|e| e.to_string())?;
        for id in ids {
            all.execute(
                "update phone_answer set taken = 1, text = '' where id = ?",
                [id],
            )
            .map_err(|e| e.to_string())?;
        }
        all.execute(
            "delete from phone_answer where taken = 1 and at < unixepoch() - ? * 86400",
            [KEPT_DAYS],
        )
        .map_err(|e| e.to_string())?;
        all.commit().map_err(|e| e.to_string())
    }
}
