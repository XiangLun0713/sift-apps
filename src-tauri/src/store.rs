//! What Sift remembers between starts: whole JSON documents by key, which can be fetched again, and your own work, which
//! cannot. Only the first kind is ever forgotten.

use rusqlite::{Connection, OptionalExtension};
use std::{
    collections::BTreeSet,
    path::Path,
    sync::{Mutex, MutexGuard},
};

mod changes;
mod doors;
mod permissions;
pub use changes::Change;
pub use doors::{Comment, Door, Suggestion};
pub use permissions::{Answer, Permission};

/// How many days `used` may run behind. Telling the day costs one write of the document.
const FRESH: u32 = 1;

mod marks;
#[cfg(test)]
mod older;
mod past;
mod scars;
pub use scars::{DAY, LATER};

pub struct Store {
    db: Mutex<Connection>,
    /// What was read since the last `keep_what_is_used`, so that reading itself never writes.
    read: Mutex<BTreeSet<String>>,
}

impl Store {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        Self::with(Connection::open(path)?)
    }

    #[cfg(test)]
    pub fn memory() -> Self {
        Self::with(Connection::open_in_memory().unwrap()).unwrap()
    }

    fn with(db: Connection) -> rusqlite::Result<Self> {
        // A write waits for the disk once instead of three times, and a big diff is read without a second copy.
        db.execute_batch("pragma journal_mode = wal; pragma mmap_size = 268435456")?;
        db.execute_batch(
            "create table if not exists doc (key text primary key, value text not null, used integer not null default (unixepoch()));
            create table if not exists draft (pr text primary key, value text not null);
            create table if not exists mark (id integer primary key, at integer not null default (unixepoch()), pr text not null, code text not null, what text not null, note text);
            create table if not exists scar (pr text primary key, approved integer not null, next integer, found text)",
        )?;
        db.execute_batch(crate::guess::TABLE)?;
        db.execute_batch(crate::weigh::TABLE)?;
        db.execute_batch(doors::TABLES)?;
        db.execute_batch(permissions::TABLE)?;
        db.execute_batch(changes::TABLES)?;
        // Answers were once stored under the repository's name, which can change.
        for kind in ["brief:1:", "check:1:"] {
            db.execute(
                "update or replace doc set key = ?1 || substr(key, instr(key, '#')) where key like ?1 || '%#%' and key not like ?1 || '#%'",
                [kind],
            )?;
        }
        Ok(Self {
            db: Mutex::new(db),
            read: Mutex::default(),
        })
    }

    pub fn db(&self) -> MutexGuard<'_, Connection> {
        self.db.lock().unwrap()
    }

    pub fn get(&self, key: &str) -> Option<String> {
        let found = self
            .db()
            .prepare_cached("select value from doc where key = ?")
            .and_then(|mut q| q.query_row([key], |r| r.get(0)).optional())
            .ok()
            .flatten();
        if found.is_some() {
            self.in_use(key);
        }
        found
    }

    /// Counts as reading a document, for one that is needed but not looked at.
    pub fn in_use(&self, key: &str) {
        self.read.lock().unwrap().insert(key.into());
    }

    /// Notes what was read, so that it is not forgotten. Writes each document once a day at most.
    pub fn keep_what_is_used(&self) {
        let read = std::mem::take(&mut *self.read.lock().unwrap());
        let mut db = self.db();
        let Ok(all) = db.transaction() else { return };
        for key in read {
            let _ = all.execute(
                "update doc set used = unixepoch() where key = ? and used < unixepoch() - ? * 86400",
                (key, FRESH),
            );
        }
        let _ = all.commit();
    }

    pub fn put(&self, key: &str, value: &str) -> Result<(), String> {
        self.db()
            .execute(
                "insert into doc (key, value) values (?, ?) on conflict (key) do update set value = excluded.value, used = unixepoch() where value is not excluded.value or used < unixepoch() - ? * 86400",
                (key, value, FRESH),
            )
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    /// Every draft with its PR, as stored.
    pub fn drafts(&self) -> Result<Vec<(String, String)>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached(
                "select pr, value from draft where pr not like 'unreadable:%' order by pr",
            )
            .map_err(|e| e.to_string())?;
        let rows = all.query_map([], |r| Ok((r.get(0)?, r.get(1)?)));
        rows.and_then(Iterator::collect).map_err(|e| e.to_string())
    }

    /// Renames a draft that cannot be read. It stays here for whoever wants to rescue it.
    pub fn set_draft_aside(&self, pr: &str) -> Result<(), String> {
        self.db()
            .execute(
                "update draft set pr = 'unreadable:' || pr || ':' || unixepoch('subsec') where pr = ?",
                [pr],
            )
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    #[cfg(test)]
    pub fn drafts_aside(&self) -> Vec<String> {
        self.db()
            .prepare("select value from draft where pr like 'unreadable:%' order by pr")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap()
    }

    /// Without a draft, the stored one goes.
    pub fn save_draft(&self, pr: &str, draft: Option<&str>) -> Result<(), String> {
        let db = self.db();
        match draft {
            Some(text) => db.execute(
                "insert into draft (pr, value) values (?, ?) on conflict (pr) do update set value = excluded.value",
                [pr, text],
            ),
            None => db.execute("delete from draft where pr = ?", [pr]),
        }
        .map(|_| ())
        .map_err(|e| e.to_string())
    }

    /// Takes in drafts from before the database held them, all or none. One that is here already is newer, so it stays.
    pub fn bring_drafts(&self, old: &[(String, String)]) -> Result<(), String> {
        let mut db = self.db();
        let all = db.transaction().map_err(|e| e.to_string())?;
        for (pr, text) in old {
            all.execute(
                "insert or ignore into draft (pr, value) values (?, ?)",
                [pr, text],
            )
            .map_err(|e| e.to_string())?;
        }
        all.commit().map_err(|e| e.to_string())
    }

    /// The documents of open PRs are in use, so what is this old belongs to a PR that closed.
    pub fn forget_older_than(&self, days: u32) {
        for old in [
            "delete from doc where used < unixepoch() - ? * 86400",
            "delete from suggestion where at < unixepoch() - ? * 86400",
            "delete from permission where at < unixepoch() - ? * 86400",
            "delete from change where at < unixepoch() - ? * 86400",
        ] {
            let _ = self.db().execute(old, [days]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn old_answers_survive_the_change_of_key() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("create table doc (key text primary key, value text not null, used integer not null default 0); insert into doc (key, value) values ('brief:1:old-name#7:abc', 'x'), ('brief:1:new-name#7:abc', 'x'), ('queue', 'q');").unwrap();
        let s = Store::with(db).unwrap();
        assert_eq!(s.get("brief:1:#7:abc").as_deref(), Some("x"));
        assert_eq!(s.get("queue").as_deref(), Some("q"));
    }

    #[test]
    fn keeps_the_latest_value_and_forgets_old_ones() {
        let s = Store::with(Connection::open_in_memory().unwrap()).unwrap();
        s.put("a", "1").unwrap();
        s.put("a", "2").unwrap();
        s.put("b", "3").unwrap();
        s.db()
            .execute("update doc set used = 0 where key = 'b'", [])
            .unwrap();
        s.forget_older_than(30);
        assert_eq!(s.get("a").as_deref(), Some("2"));
        assert_eq!(s.get("b"), None);
    }

    #[test]
    fn reading_writes_nothing_and_still_keeps_a_document() {
        let s = Store::memory();
        for key in ["read", "needed", "left alone"] {
            s.put(key, "1").unwrap();
        }
        let age = |days: u32| {
            s.db()
                .execute("update doc set used = unixepoch() - ? * 86400", [days])
                .unwrap();
        };
        age(40);
        let before = s.db().total_changes();
        assert_eq!(s.get("read").as_deref(), Some("1"));
        s.in_use("needed");
        assert_eq!(s.db().total_changes(), before);
        s.keep_what_is_used();
        s.forget_older_than(30);
        assert!(s.get("read").is_some() && s.get("needed").is_some());
        assert_eq!(s.get("left alone"), None);
    }

    #[test]
    fn nothing_is_written_twice_on_one_day() {
        let s = Store::memory();
        s.put("queue", "same").unwrap();
        let before = s.db().total_changes();
        s.put("queue", "same").unwrap();
        s.get("queue");
        s.keep_what_is_used();
        assert_eq!(s.db().total_changes(), before);
        s.put("queue", "news").unwrap();
        assert_eq!(s.get("queue").as_deref(), Some("news"));
    }

    #[test]
    fn your_work_is_never_forgotten() {
        let s = Store::memory();
        s.save_draft("acme/web#1", Some("first")).unwrap();
        s.save_draft("acme/web#1", Some("second")).unwrap();
        s.save_draft("acme/web#2", Some("gone")).unwrap();
        s.save_draft("acme/web#2", None).unwrap();
        let note = Some(r#"{"was":"a"}"#.to_string());
        s.mark("acme/web#1", "abc", &[("drop", note), ("approve", None)])
            .unwrap();
        s.forget_older_than(0);
        let draft = |pr: &str, text: &str| (pr.to_string(), text.to_string());
        assert_eq!(s.drafts().unwrap(), [draft("acme/web#1", "second")]);
        let marks: Vec<String> = s
            .db()
            .prepare("select what || ' ' || pr || ' ' || code from mark where at > unixepoch() - 60 order by id")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(marks, ["drop acme/web#1 abc", "approve acme/web#1 abc"]);
    }

    #[test]
    fn old_drafts_come_over_and_never_replace_a_newer_one() {
        let s = Store::memory();
        let draft = |pr: &str, text: &str| (pr.to_string(), text.to_string());
        s.save_draft("acme/web#1", Some("new")).unwrap();
        let old = [draft("acme/web#1", "old"), draft("acme/web#2", "old")];
        s.bring_drafts(&old).unwrap();
        s.bring_drafts(&old).unwrap();
        assert_eq!(
            s.drafts().unwrap(),
            [draft("acme/web#1", "new"), draft("acme/web#2", "old")]
        );
    }
}
