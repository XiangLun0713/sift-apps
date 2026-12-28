//! Clears away what the phone page left on this Mac. That page is gone for now, and nothing may stay that could let a
//! phone in: the key and certificate Sift answered with, and which phones were paired.

use crate::store::Store;
use std::{fs, io::ErrorKind, path::Path};

/// Runs at each start, and says what it did when there was something. What fails is tried again at the next start.
pub fn clear(store: &Store, dir: &Path) -> Result<Option<String>, String> {
    let waiting = drop_tables(store).map_err(|e| e.to_string())?;
    let had_files = match fs::remove_dir_all(dir.join("phone")) {
        Ok(()) => true,
        Err(e) if e.kind() == ErrorKind::NotFound => false,
        Err(e) => return Err(e.to_string()),
    };
    Ok((had_files || waiting.is_some()).then(|| {
        let lost = waiting.unwrap_or(0);
        format!(
            "phone: removed its key, certificate and pairings; answers in no review yet: {lost}"
        )
    }))
}

/// How many answers no review had taken in, or nothing when there were no tables.
fn drop_tables(store: &Store) -> rusqlite::Result<Option<i64>> {
    let mut db = store.db();
    let all = db.transaction()?;
    let there = |name: &str| {
        all.query_row(
            "select exists (select 1 from sqlite_master where type = 'table' and name = ?)",
            [name],
            |r| r.get::<_, bool>(0),
        )
    };
    let (phones, answers) = (there("phone")?, there("phone_answer")?);
    if !phones && !answers {
        return Ok(None);
    }
    let waiting = if answers {
        all.query_row(
            "select count(*) from phone_answer where taken = 0",
            [],
            |r| r.get(0),
        )?
    } else {
        0
    };
    all.execute_batch("drop table if exists phone; drop table if exists phone_answer")?;
    all.commit()?;
    Ok(Some(waiting))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The tables as the last version with the phone page made them.
    const OLD: &str = "
        create table phone (id integer primary key autoincrement, name text not null, key text not null unique, paired integer not null default (unixepoch()), seen integer, gone integer);
        create table phone_answer (id text primary key, at integer not null default (unixepoch()), pr text not null, code text not null, question text not null, say text not null, text text not null, taken integer not null default 0);
        insert into phone (name, key) values ('Robin', 'hash');
        insert into phone_answer (id, pr, code, question, say, text, taken) values ('1', 'acme/web#1', 'abc', 'q', 'ask', 'Why?', 0), ('2', 'acme/web#1', 'abc', 'r', 'fine', '', 1);
        insert into mark (pr, code, what) values ('acme/web#1', 'abc', 'approved')";

    fn tables(store: &Store) -> Vec<String> {
        let db = store.db();
        let mut all = db
            .prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name")
            .unwrap();
        let names = all.query_map([], |r| r.get(0)).unwrap();
        names.collect::<Result<_, _>>().unwrap()
    }

    #[test]
    fn an_update_removes_the_phone_and_nothing_else() {
        let dir = std::env::temp_dir().join(format!("sift-leftovers-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("phone")).unwrap();
        fs::write(dir.join("phone/server.key"), "secret").unwrap();
        fs::write(dir.join("config.json"), "{}").unwrap();
        let store = Store::open(&dir.join("sift.db")).unwrap();
        let before = tables(&store);
        store.db().execute_batch(OLD).unwrap();
        store.save_draft("acme/web#1", Some("mine")).unwrap();
        store.put("questions:1:abc", "asked").unwrap();

        let said = clear(&store, &dir).unwrap().unwrap();
        assert!(said.ends_with(": 1"), "{said}");
        assert!(!dir.join("phone").exists());
        assert!(dir.join("config.json").exists());
        assert_eq!(tables(&store), before);
        assert_eq!(
            store.drafts().unwrap(),
            [("acme/web#1".into(), "mine".into())]
        );
        assert_eq!(store.get("questions:1:abc").as_deref(), Some("asked"));
        let marks = |s: &Store| {
            s.db()
                .query_row("select count(*) from mark", [], |r| r.get::<_, i64>(0))
                .unwrap()
        };
        assert_eq!(marks(&store), 1);

        assert_eq!(clear(&store, &dir).unwrap(), None);
        fs::remove_dir_all(&dir).unwrap();
    }
}
