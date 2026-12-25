//! What you decided, one row for each comment or approval. It is your own work, so it is never forgotten.

use super::Store;

impl Store {
    /// Adds to the list of what you decided. `marks` holds what was done, and to which comment.
    pub fn mark(
        &self,
        pr: &str,
        code: &str,
        marks: &[(&str, Option<String>)],
    ) -> Result<(), String> {
        let mut db = self.db();
        let all = db.transaction().map_err(|e| e.to_string())?;
        for (what, note) in marks {
            all.execute(
                "insert into mark (pr, code, what, note) values (?, ?, ?, ?)",
                (pr, code, what, note),
            )
            .map_err(|e| e.to_string())?;
        }
        all.commit().map_err(|e| e.to_string())
    }

    /// What you did with Claude's comments, the oldest first: the PR, what you did, and the comment as JSON.
    pub fn decisions(&self) -> Result<Vec<(String, String, String)>, String> {
        let db = self.db();
        let mut all = db
            .prepare_cached(
                "select pr, what, note from mark where what <> 'approve' and note is not null order by id",
            )
            .map_err(|e| e.to_string())?;
        let rows = all.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)));
        rows.and_then(Iterator::collect).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_approval_is_no_decision_about_a_comment() {
        let s = Store::memory();
        let note = || Some("{}".to_string());
        s.mark("acme/web#1", "abc", &[("keep", note()), ("approve", None)])
            .unwrap();
        s.mark("acme/web#2", "abc", &[("drop", note())]).unwrap();
        let all = s.decisions().unwrap();
        let said: Vec<_> = all
            .iter()
            .map(|(pr, what, _)| format!("{what} {pr}"))
            .collect();
        assert_eq!(said, ["keep acme/web#1", "drop acme/web#2"]);
    }
}
