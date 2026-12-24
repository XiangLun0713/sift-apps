//! What Sift remembers between starts: whole JSON documents by key.

use rusqlite::{Connection, OptionalExtension};
use std::{path::Path, sync::Mutex};

pub struct Store(Mutex<Connection>);

impl Store {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        Self::with(Connection::open(path)?)
    }

    #[cfg(test)]
    pub fn memory() -> Self {
        Self::with(Connection::open_in_memory().unwrap()).unwrap()
    }

    fn with(db: Connection) -> rusqlite::Result<Self> {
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
        Ok(Self(Mutex::new(db)))
    }

    pub fn get(&self, key: &str) -> Option<String> {
        let db = self.0.lock().unwrap();
        db.query_row(
            "update doc set used = unixepoch() where key = ? returning value",
            [key],
            |r| r.get(0),
        )
        .optional()
        .ok()
        .flatten()
    }

    pub fn put(&self, key: &str, value: &str) -> Result<(), String> {
        self.0
            .lock()
            .unwrap()
            .execute(
                "insert into doc (key, value) values (?, ?) on conflict (key) do update set value = excluded.value, used = unixepoch()",
                [key, value],
            )
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    /// Open PRs are touched on every check, so what is this old belongs to a PR that closed.
    pub fn forget_older_than(&self, days: u32) {
        let _ = self.0.lock().unwrap().execute(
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
        s.0.lock()
            .unwrap()
            .execute("update doc set used = 0 where key = 'b'", [])
            .unwrap();
        s.forget_older_than(30);
        assert_eq!(s.get("a").as_deref(), Some("2"));
        assert_eq!(s.get("b"), None);
    }
}
