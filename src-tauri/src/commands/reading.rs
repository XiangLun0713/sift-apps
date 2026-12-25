//! Reading a PR: what Claude says about it, its commits, and which files you have seen.

use crate::{
    app::{config, log, may_read, ours},
    claude::{self, Reader},
    config::Reading,
    feature, github,
    pr::PrRef,
    read,
    store::Store,
};
use serde_json::Value;
use tauri::{AppHandle, Manager, State};

feature![
    brief,
    second_read,
    left,
    stack_brief,
    commits,
    commit_files,
    viewed,
    set_viewed
];

/// For a PR you opened before its turn in the background came. `own` is whether you wrote it.
#[tauri::command(async)]
fn brief(app: AppHandle, store: State<'_, Store>, pr: Value, own: bool) -> Result<Value, String> {
    may_read(&app, &pr)?;
    let files = github::files(&store, &pr)?;
    let (brief, asked) = claude::read(&store, &pr, &files, own)?;
    if asked {
        log(
            &app,
            &format!("Claude read {} on opening", claude::name(&pr)),
        );
    }
    Ok(brief)
}

/// The interface asks for this when a PR would otherwise enter the fast lane.
#[tauri::command(async)]
fn second_read(app: AppHandle, store: State<'_, Store>, pr: Value) -> Result<Value, String> {
    may_read(&app, &pr)?;
    let files = github::files(&store, &pr)?;
    let done = claude::second_read(&store, &app.state::<Reader>(), &pr, &files);
    if !matches!(done, Ok((_, false))) {
        let usd = done.as_ref().map(|(c, _)| c["usd"].as_f64());
        log(
            &app,
            &format!("second read of {}: {usd:?}", claude::name(&pr)),
        );
    }
    done.map(|(check, _)| check)
}

/// `how` is `never`, `once` or `again`.
#[tauri::command(async)]
fn left(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Value,
    how: String,
) -> Result<Option<Value>, String> {
    may_read(&app, &pr)?;
    let how = match &*how {
        "again" => claude::Ask::Again,
        "once" => claude::Ask::Once,
        _ => claude::Ask::Never,
    };
    let files = github::files(&store, &pr)?;
    let asked = std::cell::Cell::new(false);
    let talk = || {
        asked.set(true);
        github::talk(&pr)
    };
    let done = claude::left(&store, &pr, &files, talk, how);
    if asked.get() {
        let usd = done.as_ref().map(|d| d.as_ref().map(|d| d["usd"].as_f64()));
        log(
            &app,
            &format!("what is left on {}: {usd:?}", claude::name(&pr)),
        );
    }
    done
}

#[tauri::command(async)]
fn stack_brief(app: AppHandle, store: State<'_, Store>, text: String) -> Result<Value, String> {
    if config(&app)?.reading == Reading::Off {
        return Err("Claude is off in Settings".into());
    }
    claude::read_stack(&store, &text)
}

#[tauri::command(async)]
fn commits(app: AppHandle, pr: PrRef) -> Result<Vec<read::Commit>, String> {
    ours(&app, &pr)?;
    read::commits(&pr)
}

#[tauri::command(async)]
fn commit_files(app: AppHandle, pr: PrRef, oid: String) -> Result<Vec<Value>, String> {
    ours(&app, &pr)?;
    read::commit_files(&pr, &oid)
}

#[tauri::command(async)]
fn viewed(app: AppHandle, pr: PrRef) -> Result<read::Viewed, String> {
    ours(&app, &pr)?;
    read::viewed(&pr)
}

#[tauri::command(async)]
fn set_viewed(app: AppHandle, pr: PrRef, id: String, path: String, on: bool) -> Result<(), String> {
    ours(&app, &pr)?;
    read::set_viewed(&id, &path, on)
}
