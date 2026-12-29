//! Going back to the version before must cost you nothing, so an older Sift has to work with what a newer one left. When
//! a test here fails, add a table or a column in place of changing one. The same goes for `config.json`: an older Sift
//! passes over a field it does not know, but cannot read a new word in one it does.

use super::Store;
use rusqlite::Connection;

/// The tables as 1.1.0 makes them, the oldest version that anybody can go back to. Never change these.
const OLD: &str = include_str!("tables-1.1.0.sql");

#[derive(Debug, PartialEq)]
struct Column {
    name: String,
    kind: String,
    key: i64,
    /// Whether a row may be written without it.
    free: bool,
}

fn columns(db: &Connection, table: &str) -> Vec<Column> {
    let mut all = db
        .prepare("select name, type, pk, \"notnull\" = 0 or dflt_value is not null from pragma_table_info(?)")
        .unwrap();
    let rows = all.query_map([table], |r| {
        Ok(Column {
            name: r.get(0)?,
            kind: r.get(1)?,
            key: r.get(2)?,
            free: r.get(3)?,
        })
    });
    rows.unwrap().collect::<Result<_, _>>().unwrap()
}

#[test]
fn an_older_sift_finds_every_table_and_can_write_in_it() {
    let new = Store::memory();
    let old = Connection::open_in_memory().unwrap();
    for create in OLD.lines() {
        old.execute_batch(create).unwrap();
        let table = (create.strip_prefix("create table if not exists "))
            .and_then(|rest| rest.split_once(' '))
            .unwrap()
            .0;
        let (was, now) = (columns(&old, table), columns(&new.db(), table));
        assert!(!was.is_empty(), "{table}");
        for column in &was {
            assert!(
                now.contains(column),
                "{table}: {column:?} is gone or changed"
            );
        }
        for column in now.iter().filter(|c| !was.contains(c)) {
            assert!(
                column.free && column.key == 0,
                "{table}: an older Sift cannot leave out {column:?}"
            );
        }
        // What an older version runs at its start changes nothing.
        new.db().execute_batch(create).unwrap();
    }
}
