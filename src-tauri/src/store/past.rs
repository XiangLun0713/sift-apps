//! Looking at stored documents without counting it as use, so that a closed PR is still forgotten in time.

use super::Store;
use rusqlite::OptionalExtension;

impl Store {
    /// The names of all documents of one kind, the oldest first. `kind` is what stands before the first colon.
    pub fn names(&self, kind: &str) -> Result<Vec<String>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached(
                "select key from doc where key >= ?1 || ':' and key < ?1 || ';' order by rowid",
            )
            .map_err(|e| e.to_string())?;
        let rows = all.query_map([kind], |r| r.get(0));
        rows.and_then(Iterator::collect).map_err(|e| e.to_string())
    }

    pub fn peek(&self, key: &str) -> Result<Option<String>, String> {
        self.db()
            .prepare_cached("select value from doc where key = ?")
            .and_then(|mut q| q.query_row([key], |r| r.get(0)).optional())
            .map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_look_does_not_keep_a_document() {
        let s = Store::memory();
        for name in ["files:acme/web#1@one", "filesystem", "code:acme/web#1@one"] {
            s.put(name, "[]").unwrap();
        }
        s.db()
            .execute("update doc set used = unixepoch() - 40 * 86400", [])
            .unwrap();
        assert_eq!(s.names("files").unwrap(), ["files:acme/web#1@one"]);
        let look = s.peek("files:acme/web#1@one").unwrap();
        assert_eq!(look.as_deref(), Some("[]"));
        s.keep_what_is_used();
        s.forget_older_than(30);
        assert!(s.names("files").unwrap().is_empty());
    }
}
