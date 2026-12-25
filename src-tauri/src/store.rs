//! What Sift remembers between starts: whole JSON documents by key.

use rusqlite::{Connection, OptionalExtension};
use std::{
    collections::BTreeSet,
    path::Path,
    sync::{Mutex, MutexGuard},
};

/// How many days `used` may run behind. Telling the day costs one write of the document.
const FRESH: u32 = 1;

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
            "create table if not exists doc (key text primary key, value text not null, used integer not null default (unixepoch()))",
        )?;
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

    fn db(&self) -> MutexGuard<'_, Connection> {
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

    /// The documents of open PRs are in use, so what is this old belongs to a PR that closed.
    pub fn forget_older_than(&self, days: u32) {
        let _ = self.db().execute(
            "delete from doc where used < unixepoch() - ? * 86400",
            [days],
        );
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
}
