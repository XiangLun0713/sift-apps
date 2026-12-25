//! The lists, and what is known of each PR in them.

use crate::{
    app::{config, ours},
    claude, feature, find, github,
    pr::PrRef,
    store::Store,
};
use serde_json::{Value, json};
use tauri::{AppHandle, State};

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
fn queue(store: State<'_, Store>) -> Value {
    let queue = store
        .get("queue")
        .and_then(|q| serde_json::from_str::<Value>(&q).ok());
    let (mut briefs, mut checks) = (serde_json::Map::new(), serde_json::Map::new());
    let prs = |k: &str| {
        queue
            .as_ref()
            .and_then(|q| q[k].as_array().cloned())
            .unwrap_or_default()
    };
    let known = |key: String| store.get(&key).and_then(|v| serde_json::from_str(&v).ok());
    for pr in prs("asked").iter().chain(&prs("mine")) {
        let Some(files) = github::known_files(&store, pr) else {
            continue;
        };
        if let Some(b) = known(claude::key(pr, &files)) {
            briefs.insert(claude::name(pr), b);
        }
        if let Some(c) = known(claude::check_key(pr, &files)) {
            checks.insert(claude::name(pr), c);
        }
    }
    json!({ "queue": queue, "briefs": briefs, "checks": checks })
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
