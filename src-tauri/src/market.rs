//! The marketplace: one folder in Sift's own repository, with what others made for Sift.
//!
//! This is the one place that reads a repository you did not choose, so it takes no owner and no name. What it reads is
//! fixed here: this folder, when you open the page. All of it is text by other people, and the window checks each item
//! before it shows it.

use crate::{feature, github, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::BTreeMap,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::State;

mod names;
pub mod picture;
mod secrets;
pub mod send;

feature![market];

/// Another branch only when Sift is built with its name, to try a folder out before it is on `main`.
const BRANCH: &str = match option_env!("SIFT_MARKET_BRANCH") {
    Some(branch) => branch,
    None => "main",
};
/// All of the folder in one question: the kinds, the items in each, and their files.
const QUESTION: &str = r#"query($at:String!){repository(owner:"XiangLun0713",name:"sift-apps"){object(expression:$at){...on Tree{entries{name object{...on Tree{entries{name object{...on Tree{entries{name object{...on Blob{byteSize text}}}}}}}}}}}}}"#;
/// Far more than an item may have. The window says no to one that is too large, so nothing is cut here.
const MOST: u64 = 64 << 10;

#[derive(Debug, Deserialize, PartialEq, Serialize)]
struct Item {
    kind: String,
    folder: String,
    files: BTreeMap<String, String>,
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
struct Market {
    items: Vec<Item>,
    /// When it was read, in seconds.
    at: u64,
    /// Why this is an older answer.
    #[serde(default)]
    problem: Option<String>,
}

fn entries(tree: &Value) -> impl Iterator<Item = (&str, &Value)> {
    (tree["entries"].as_array().into_iter().flatten())
        .filter_map(|e| Some((e["name"].as_str()?, &e["object"])))
}

/// A file that is no text or too large is left empty, so that its item is not taken for a whole one.
fn text(file: &Value) -> String {
    let fits = file["byteSize"].as_u64().is_some_and(|n| n <= MOST);
    let text = file["text"].as_str().filter(|_| fits);
    text.unwrap_or_default().into()
}

/// A repository without the folder has an empty marketplace.
fn items(answer: &Value) -> Vec<Item> {
    entries(&answer["data"]["repository"]["object"])
        .flat_map(|(kind, all)| entries(all).map(move |(folder, item)| (kind, folder, item)))
        // Beside the items can stand a file that explains the folder.
        .filter(|(_, _, item)| item["entries"].is_array())
        .map(|(kind, folder, item)| Item {
            kind: kind.into(),
            folder: folder.into(),
            files: entries(item)
                .map(|(name, file)| (name.into(), text(file)))
                .collect(),
        })
        .collect()
}

fn key() -> String {
    format!("market:1:{BRANCH}")
}

fn kept(store: &Store) -> Option<Market> {
    serde_json::from_str(&store.get(&key())?).ok()
}

/// What GitHub says now, or else what it said last with the reason why that is older.
fn read(
    store: &Store,
    now: u64,
    ask: impl Fn(&str) -> Result<Value, String>,
) -> Result<Market, String> {
    match ask(&format!("{BRANCH}:marketplace")) {
        Ok(answer) => {
            let market = Market {
                items: items(&answer),
                at: now,
                problem: None,
            };
            let text = serde_json::to_string(&market).map_err(|e| e.to_string())?;
            store.put(&key(), &text)?;
            Ok(market)
        }
        Err(why) => match kept(store) {
            Some(old) => Ok(Market {
                problem: Some(why),
                ..old
            }),
            None => Err(why),
        },
    }
}

/// Without `ask` nobody is asked, and it gives what was kept.
#[tauri::command(async)]
fn market(store: State<'_, Store>, ask: bool) -> Result<Option<Market>, String> {
    if !ask {
        return Ok(kept(&store));
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    read(&store, now, |at| github::graphql(QUESTION, &[("at", at)])).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn tree(entries: &[(&str, Value)]) -> Value {
        let all: Vec<Value> = (entries.iter())
            .map(|(name, object)| json!({ "name": name, "object": object }))
            .collect();
        json!({ "entries": all })
    }
    fn file(text: &str) -> Value {
        json!({ "byteSize": text.len(), "text": text })
    }
    fn answer(folder: Value) -> Value {
        json!({ "data": { "repository": { "object": folder } } })
    }

    #[test]
    fn it_can_only_ask_for_the_one_folder_of_the_one_repository() {
        assert_eq!(QUESTION.matches("repository(").count(), 1);
        assert_eq!(QUESTION.matches('$').count(), 2, "only the branch varies");
        let store = Store::memory();
        read(&store, 1, |at| {
            assert_eq!(at, format!("{BRANCH}:marketplace"));
            Ok(json!({}))
        })
        .unwrap();
    }

    #[test]
    fn every_item_comes_with_its_files() {
        let count = tree(&[
            ("item.json", file("{}")),
            ("plugin.ts", file("() => []")),
            ("huge.md", json!({ "byteSize": MOST + 1, "text": "x" })),
            ("photo.png", json!({ "byteSize": 9, "text": null })),
        ]);
        let all = answer(tree(&[
            ("README.md", file("# Marketplace")),
            (
                "plugins",
                tree(&[("count", count), ("notes.md", file("x"))]),
            ),
            (
                "pets",
                tree(&[("robin", tree(&[("code.txt", file("pet1-"))]))]),
            ),
        ]));
        let found = items(&all);
        let names: Vec<_> = (found.iter())
            .map(|i| (i.kind.as_str(), i.folder.as_str()))
            .collect();
        assert_eq!(names, [("plugins", "count"), ("pets", "robin")]);
        assert_eq!(found[0].files["plugin.ts"], "() => []");
        assert_eq!(found[0].files["huge.md"], "");
        assert_eq!(found[0].files["photo.png"], "");
        assert_eq!(items(&answer(Value::Null)), []);
    }

    #[test]
    fn offline_you_get_what_was_read_last_and_when() {
        let store = Store::memory();
        let offline = |_: &str| Err("no network".to_string());
        assert_eq!(read(&store, 5, offline), Err("no network".into()));
        assert_eq!(kept(&store), None);
        let pets = tree(&[("robin", tree(&[("code.txt", file("pet1-"))]))]);
        let all = answer(tree(&[("pets", pets)]));
        let now = read(&store, 7, |_| Ok(all.clone())).unwrap();
        assert_eq!((now.at, now.items.len(), &now.problem), (7, 1, &None));
        assert_eq!(kept(&store).unwrap(), now);
        let old = read(&store, 9, offline).unwrap();
        assert_eq!((old.at, old.items), (7, now.items));
        assert_eq!(old.problem.as_deref(), Some("no network"));
    }

    /// Reads the real folder. Run it by hand when the question changes.
    #[test]
    #[ignore = "talks to GitHub"]
    fn github_understands_the_question() {
        let at = format!("{BRANCH}:marketplace");
        let answer = github::graphql(QUESTION, &[("at", &at)]).unwrap();
        assert!(answer["data"]["repository"].is_object(), "{answer}");
    }
}
