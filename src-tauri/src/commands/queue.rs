//! The lists, and what is known of each PR in them.

use crate::{
    app::{config, ours},
    claude, feature, find, github,
    pr::PrRef,
    store::Store,
};
use serde::{Deserialize, Serialize, de::IgnoredAny};
use serde_json::{Value, json};
use tauri::{AppHandle, State, ipc::Response};

feature![
    queue,
    one,
    find_prs,
    people,
    description,
    known_description,
    files,
    files_at,
    file_text
];

/// The last queue GitHub gave, so the window is never empty while a check runs.
#[tauri::command(async)]
fn queue(store: State<'_, Store>) -> Response {
    Response::new(known(&store))
}

/// What names a PR and its code. The rest of the queue goes to the interface as it is stored.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Named {
    repository: Value,
    number: u64,
    head_ref_oid: String,
}
#[derive(Default, Deserialize)]
#[serde(default)]
struct Lists {
    asked: Vec<Named>,
    mine: Vec<Named>,
    agents: Vec<Named>,
}

/// Puts the answer together from the stored texts, because taking them apart and writing them again took most
/// of the time. Each is still checked, so a broken one is left out and cannot spoil the others.
fn known(store: &Store) -> String {
    let stored = store.get("queue").and_then(|text| {
        let lists: Lists = serde_json::from_str(&text).ok()?;
        Some((text, lists))
    });
    let (queue, lists) = stored.unwrap_or_else(|| ("null".into(), Lists::default()));
    let (mut briefs, mut checks) = (Vec::new(), Vec::new());
    for pr in (lists.asked.iter()).chain(&lists.mine).chain(&lists.agents) {
        let pr = json!(pr);
        let Some(code) = github::known_code(store, &pr) else {
            continue;
        };
        let name = json!(claude::name(&pr));
        let entry = |key: String| {
            let text = store.get(&key)?;
            serde_json::from_str::<IgnoredAny>(&text).ok()?;
            Some(format!("{name}:{text}"))
        };
        briefs.extend(entry(claude::brief_key(&pr, &code)));
        checks.extend(entry(claude::check_key(&pr, &code)));
    }
    let (briefs, checks) = (briefs.join(","), checks.join(","));
    format!(r#"{{"queue":{queue},"briefs":{{{briefs}}},"checks":{{{checks}}}}}"#)
}

#[tauri::command(async)]
fn one(app: AppHandle, pr: PrRef) -> Result<Value, String> {
    ours(&app, &pr)?;
    github::one(&pr)
}

#[tauri::command(async)]
fn find_prs(
    app: AppHandle,
    store: State<'_, Store>,
    text: String,
) -> Result<Vec<find::Found>, String> {
    find::find(&store, &config(&app)?, &text)
}

#[tauri::command(async)]
fn people(app: AppHandle, store: State<'_, Store>) -> Result<Vec<find::Person>, String> {
    Ok(find::people(&store, &config(&app)?.owners))
}

#[tauri::command(async)]
fn description(app: AppHandle, store: State<'_, Store>, pr: PrRef) -> Result<String, String> {
    ours(&app, &pr)?;
    github::description(&store, &pr)
}

#[tauri::command(async)]
fn known_description(store: State<'_, Store>, pr: PrRef) -> Option<String> {
    github::known_description(&store, &pr)
}

#[tauri::command(async)]
fn files(store: State<'_, Store>, pr: Value) -> Result<String, String> {
    github::files(&store, &pr)
}

#[tauri::command(async)]
fn files_at(store: State<'_, Store>, pr: Value, oid: String) -> Result<String, String> {
    github::files_at(&store, &pr, &oid)
}

#[tauri::command(async)]
fn file_text(pr: Value, path: String) -> Result<String, String> {
    github::file_text(&pr, &path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pr(number: u64) -> Value {
        json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": number,
            "headRefOid": "one", "title": "“Quotes” and \\" })
    }

    #[test]
    fn the_list_comes_with_what_claude_said_and_reads_no_diff_twice() {
        let s = Store::memory();
        let queue =
            json!({ "me": "robin", "asked": [pr(1), pr(2)], "mine": [pr(3)], "failed": [] });
        s.put("queue", &queue.to_string()).unwrap();
        s.put("files:acme/web#1@one", "[1]").unwrap();
        s.put("files:acme/web#3@one", "[3]").unwrap();
        s.put(&claude::key(&pr(1), "[1]"), r#"{"said":1}"#).unwrap();
        s.put(&claude::key(&pr(3), "[3]"), "{ broken").unwrap();
        let check = claude::check_key(&pr(3), &claude::hash(&["[3]"]));
        s.put(&check, r#"{"said":3}"#).unwrap();
        let want = json!({ "queue": queue, "briefs": { "acme/web#1": { "said": 1 } },
            "checks": { "acme/web#3": { "said": 3 } } });
        let read = || serde_json::from_str::<Value>(&known(&s)).unwrap();
        assert_eq!(read(), want);
        // From now on the hash is enough.
        s.put("files:acme/web#1@one", "not looked at").unwrap();
        assert_eq!(read(), want);
    }

    #[test]
    fn without_a_queue_the_answer_is_empty() {
        let s = Store::memory();
        let empty = r#"{"queue":null,"briefs":{},"checks":{}}"#;
        assert_eq!(known(&s), empty);
        s.put("queue", "{ broken").unwrap();
        assert_eq!(known(&s), empty);
    }
}
