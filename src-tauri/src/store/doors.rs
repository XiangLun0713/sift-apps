//! Which AIs you let in, and the comments they suggest. A suggestion waits here until you keep or drop it, so no AI
//! can touch a draft of yours.

use super::Store;
use rusqlite::{OptionalExtension, Row};
use serde::Serialize;

pub const TABLES: &str = "create table if not exists door (name text primary key collate nocase, owners text not null, code integer not null, key text not null unique, seen integer);
    create table if not exists suggestion (id integer primary key, at integer not null default (unixepoch()), door text not null collate nocase, pr text not null, code text not null, path text not null, line integer not null, quote text not null, text text not null, why text not null, state text not null default 'waiting')";

/// How many suggestions of one AI may wait at the same time, so that none can bury you.
const MOST: i64 = 100;

/// An AI you let in. The key is in the command that connects it, and stands for its name.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Door {
    pub name: String,
    /// The owners whose PRs it may read. Without any, it is off.
    pub owners: Vec<String>,
    /// Whether it gets the diff too.
    pub code: bool,
    pub key: String,
    /// When it last asked for something, in seconds.
    pub seen: Option<i64>,
    pub kept: i64,
    pub dropped: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Comment {
    pub path: String,
    pub line: u32,
    /// The code it is about, as it stands in the diff.
    pub quote: String,
    pub text: String,
    pub why: String,
}

#[derive(Debug, Serialize)]
pub struct Suggestion {
    pub id: i64,
    pub door: String,
    /// As `keyOf` names it.
    pub pr: String,
    pub commit: String,
    #[serde(flatten)]
    pub comment: Comment,
}

const DOOR: &str = "select name, owners, code, key, seen,
    (select count(*) from suggestion where door = name and state = 'kept'),
    (select count(*) from suggestion where door = name and state = 'dropped') from door";

fn door(r: &Row) -> rusqlite::Result<Door> {
    let owners: String = r.get(1)?;
    Ok(Door {
        name: r.get(0)?,
        // A list that cannot be read lets nobody in.
        owners: serde_json::from_str(&owners).unwrap_or_default(),
        code: r.get(2)?,
        key: r.get(3)?,
        seen: r.get(4)?,
        kept: r.get(5)?,
        dropped: r.get(6)?,
    })
}

pub(super) fn said(e: rusqlite::Error) -> String {
    e.to_string()
}

impl Store {
    pub fn doors(&self) -> Result<Vec<Door>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached(&format!("{DOOR} order by name"))
            .map_err(said)?;
        let rows = all.query_map([], door).map_err(said)?;
        rows.collect::<Result<_, _>>().map_err(said)
    }

    /// The AI behind a key, noted as seen. Once a minute is enough, because each note is a write.
    pub fn door(&self, key: &str) -> Result<Option<Door>, String> {
        let db = self.db();
        let found = db
            .query_row(&format!("{DOOR} where key = ?"), [key], door)
            .optional()
            .map_err(said)?;
        db.execute(
            "update door set seen = unixepoch() where key = ? and (seen is null or seen < unixepoch() - 60)",
            [key],
        )
        .map_err(said)?;
        Ok(found)
    }

    /// A new AI gets a key of its own. A known one keeps it.
    pub fn save_door(&self, name: &str, owners: &[String], code: bool) -> Result<(), String> {
        let owners = serde_json::to_string(owners).map_err(|e| e.to_string())?;
        self.db()
            .execute(
                "insert into door (name, owners, code, key) values (?, ?, ?, lower(hex(randomblob(16)))) on conflict (name) do update set owners = excluded.owners, code = excluded.code",
                (name, owners, code),
            )
            .map(|_| ())
            .map_err(said)
    }

    /// Its key stops working, and what it suggested goes.
    pub fn remove_door(&self, name: &str) -> Result<(), String> {
        let mut db = self.db();
        let all = db.transaction().map_err(said)?;
        for table in [
            "delete from suggestion where door = ?",
            "delete from permission where door = ?",
            "delete from told where door = ?",
            "delete from door where name = ?",
        ] {
            all.execute(table, [name]).map_err(said)?;
        }
        all.commit().map_err(said)
    }

    /// Hands in one comment. One you already have, or once decided on, is refused with the reason.
    pub fn suggest(&self, door: &str, pr: &str, commit: &str, c: &Comment) -> Result<(), String> {
        let mut db = self.db();
        let all = db.transaction().map_err(said)?;
        // What it said about older code can no longer be kept.
        all.execute(
            "delete from suggestion where door = ? and pr = ? and code <> ? and state = 'waiting'",
            (door, pr, commit),
        )
        .map_err(said)?;
        let known: Option<String> = all
            .query_row(
                "select state from suggestion where door = ? and pr = ? and path = ? and text = ? and (line = ? or state <> 'waiting')",
                (door, pr, &c.path, &c.text, c.line),
                |r| r.get(0),
            )
            .optional()
            .map_err(said)?;
        if let Some(state) = known {
            return Err(match state.as_str() {
                "waiting" => "this comment is waiting for them already",
                "kept" => "they kept this comment already",
                _ => "they dropped this comment before",
            }
            .into());
        }
        let waiting: i64 = all
            .query_row(
                "select count(*) from suggestion where door = ? and state = 'waiting'",
                [door],
                |r| r.get(0),
            )
            .map_err(said)?;
        if waiting >= MOST {
            return Err(format!(
                "{MOST} of your comments are waiting for them. They have to look at those first"
            ));
        }
        all.execute(
            "insert into suggestion (door, pr, code, path, line, quote, text, why) values (?, ?, ?, ?, ?, ?, ?, ?)",
            (door, pr, commit, &c.path, c.line, &c.quote, &c.text, &c.why),
        )
        .map_err(said)?;
        all.commit().map_err(said)
    }

    /// Everything that waits for your yes, oldest first.
    pub fn suggestions(&self) -> Result<Vec<Suggestion>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached("select id, door, pr, code, path, line, quote, text, why from suggestion where state = 'waiting' order by id")
            .map_err(said)?;
        let rows = all
            .query_map([], |r| {
                Ok(Suggestion {
                    id: r.get(0)?,
                    door: r.get(1)?,
                    pr: r.get(2)?,
                    commit: r.get(3)?,
                    comment: Comment {
                        path: r.get(4)?,
                        line: r.get(5)?,
                        quote: r.get(6)?,
                        text: r.get(7)?,
                        why: r.get(8)?,
                    },
                })
            })
            .map_err(said)?;
        rows.collect::<Result<_, _>>().map_err(said)
    }

    /// False when it was no longer waiting, so nothing is kept twice.
    pub fn decide(&self, id: i64, keep: bool) -> Result<bool, String> {
        self.db()
            .execute(
                "update suggestion set state = ? where id = ? and state = 'waiting'",
                (if keep { "kept" } else { "dropped" }, id),
            )
            .map(|n| n > 0)
            .map_err(said)
    }

    /// Changes only when another program wrote to the database, which is how an AI's session reaches the window.
    pub fn written_elsewhere(&self) -> i64 {
        self.db()
            .query_row("pragma data_version", [], |r| r.get(0))
            .unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PR: &str = "acme/web#1";

    fn comment(line: u32, text: &str) -> Comment {
        Comment {
            path: "a.ts".into(),
            line,
            quote: "retry()".into(),
            text: text.into(),
            why: String::new(),
        }
    }

    #[test]
    fn an_ai_keeps_its_key_until_it_is_removed() {
        let s = Store::memory();
        s.save_door("Gemini CLI", &["acme".into()], false).unwrap();
        let first = s.doors().unwrap().remove(0);
        assert_eq!(first.key.len(), 32);
        s.save_door("gemini cli", &[], true).unwrap();
        let [now] = &s.doors().unwrap()[..] else {
            panic!("one AI, whatever the case of its name")
        };
        assert_eq!((&now.key, now.code), (&first.key, true));
        assert!(now.owners.is_empty());
        assert!(s.door(&first.key).unwrap().is_some());
        assert!(s.doors().unwrap()[0].seen.is_some());
        s.remove_door("Gemini CLI").unwrap();
        s.save_door("Gemini CLI", &["acme".into()], false).unwrap();
        assert_eq!(s.door(&first.key).unwrap(), None);
    }

    #[test]
    fn a_comment_is_decided_once_and_never_comes_back() {
        let s = Store::memory();
        s.save_door("Codex", &["acme".into()], false).unwrap();
        s.suggest("Codex", PR, "one", &comment(3, "Why?")).unwrap();
        assert!(s.suggest("Codex", PR, "one", &comment(3, "Why?")).is_err());
        s.suggest("Codex", PR, "one", &comment(9, "Why?")).unwrap();
        let ids: Vec<i64> = s.suggestions().unwrap().iter().map(|x| x.id).collect();
        assert_eq!(s.decide(ids[0], false), Ok(true));
        assert_eq!(s.decide(ids[0], true), Ok(false));
        assert_eq!(s.decide(ids[1], true), Ok(true));
        // Also not on another line, or after a push.
        assert!(s.suggest("Codex", PR, "two", &comment(4, "Why?")).is_err());
        let d = s.doors().unwrap().remove(0);
        assert_eq!((d.kept, d.dropped), (1, 1));
    }

    #[test]
    fn new_code_replaces_what_was_said_about_the_old_and_only_from_that_ai() {
        let s = Store::memory();
        s.suggest("Codex", PR, "one", &comment(3, "Old")).unwrap();
        s.suggest("Other", PR, "one", &comment(3, "Stays")).unwrap();
        s.suggest("Codex", PR, "two", &comment(3, "New")).unwrap();
        let texts: Vec<String> = s
            .suggestions()
            .unwrap()
            .into_iter()
            .map(|x| x.comment.text)
            .collect();
        assert_eq!(texts, ["Stays", "New"]);
    }

    #[test]
    fn what_an_ai_said_is_forgotten_and_the_ai_is_not() {
        let s = Store::memory();
        s.save_door("Codex", &["acme".into()], false).unwrap();
        s.suggest("Codex", PR, "one", &comment(1, "Old")).unwrap();
        s.db()
            .execute("update suggestion set at = unixepoch() - 40 * 86400", [])
            .unwrap();
        s.suggest("Codex", PR, "one", &comment(2, "New")).unwrap();
        s.forget_older_than(30);
        assert_eq!(s.suggestions().unwrap()[0].comment.text, "New");
        assert_eq!(
            (s.suggestions().unwrap().len(), s.doors().unwrap().len()),
            (1, 1)
        );
    }

    #[test]
    fn one_ai_cannot_bury_you() {
        let s = Store::memory();
        for n in 0..MOST as u32 {
            s.suggest("Codex", PR, "one", &comment(n, "Hm")).unwrap();
        }
        assert!(s.suggest("Codex", PR, "one", &comment(999, "Hm")).is_err());
        assert!(s.suggest("Other", PR, "one", &comment(1, "Hm")).is_ok());
    }

    #[test]
    fn the_window_hears_of_another_program_and_not_of_itself() {
        let file = std::env::temp_dir().join(format!("sift-doors-{}.db", std::process::id()));
        let (window, session) = (Store::open(&file).unwrap(), Store::open(&file).unwrap());
        let before = window.written_elsewhere();
        window.save_door("Codex", &["acme".into()], false).unwrap();
        assert_eq!(window.written_elsewhere(), before);
        session
            .suggest("Codex", PR, "one", &comment(3, "Why?"))
            .unwrap();
        assert_ne!(window.written_elsewhere(), before);
        assert_eq!(window.suggestions().unwrap().len(), 1);
        drop((window, session));
        for end in ["db", "db-wal", "db-shm"] {
            let _ = std::fs::remove_file(file.with_extension(end));
        }
    }
}
