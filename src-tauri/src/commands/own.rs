//! Your own PRs: editing, updating, merging and handing them over.

use crate::{
    app::{config, log, ours, sent},
    edit, feature, github, given, handoff, own,
    pr::PrRef,
    store::Store,
};
use tauri::{AppHandle, Manager, State};

feature![
    edit_now,
    edit_find,
    edit_save,
    behind,
    update_branch,
    merge_plan,
    merge,
    set_draft,
    set_open,
    hand_off,
    asked_and_given
];

#[tauri::command(async)]
fn edit_now(app: AppHandle, pr: PrRef) -> Result<edit::Now, String> {
    ours(&app, &pr)?;
    edit::look(&pr)
}

#[tauri::command(async)]
fn edit_find(app: AppHandle, pr: PrRef, text: String) -> Result<edit::Found, String> {
    ours(&app, &pr)?;
    edit::find(&pr, &text)
}

#[tauri::command(async)]
fn edit_save(
    app: AppHandle,
    pr: PrRef,
    edit: edit::Edit,
    images: Vec<github::Image>,
) -> Result<String, String> {
    ours(&app, &pr)?;
    let done = edit::save(&pr, &edit, &images);
    sent(
        &app,
        &format!("edit of {pr}"),
        done.as_ref().map(|_| ()).map_err(String::clone),
    )?;
    done
}

#[tauri::command(async)]
fn behind(app: AppHandle, pr: PrRef, branch: String) -> Result<own::Behind, String> {
    ours(&app, &pr)?;
    own::behind(&pr, &branch)
}

#[tauri::command(async)]
fn update_branch(app: AppHandle, pr: PrRef, branch: String, commit: String) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = own::update(&pr, &branch, &commit);
    sent(&app, &format!("branch update of {pr}"), done)
}

/// Looks at how a PR can merge. Changes nothing.
#[tauri::command(async)]
fn merge_plan(app: AppHandle, pr: PrRef) -> Result<own::Plan, String> {
    ours(&app, &pr)?;
    own::look(&pr)
}

#[tauri::command(async)]
fn merge(
    app: AppHandle,
    pr: PrRef,
    way: String,
    method: String,
    commit: String,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = own::merge(&pr, &way, &method, &commit);
    sent(&app, &format!("merge ({way}) of {pr}"), done)
}

#[tauri::command(async)]
fn set_draft(app: AppHandle, pr: PrRef, draft: bool) -> Result<(), String> {
    ours(&app, &pr)?;
    let what = if draft { "back to draft" } else { "mark ready" };
    sent(&app, &format!("{what} of {pr}"), own::set_draft(&pr, draft))
}

#[tauri::command(async)]
fn set_open(app: AppHandle, pr: PrRef, open: bool) -> Result<(), String> {
    ours(&app, &pr)?;
    let what = if open { "reopen" } else { "close" };
    sent(&app, &format!("{what} {pr}"), own::set_open(&pr, open))
}

#[tauri::command(async)]
fn hand_off(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    branch: String,
    blockers: Vec<String>,
) -> Result<String, String> {
    ours(&app, &pr)?;
    let folder = config(&app)?.code;
    if folder.is_empty() {
        return Err("Choose the folder with your checkouts in Settings first".into());
    }
    let folder = match folder.strip_prefix("~/") {
        Some(rest) => app.path().home_dir().map_err(|e| e.to_string())?.join(rest),
        None => folder.into(),
    };
    let done = handoff::open(&store, &folder, &pr, &branch, &blockers);
    log(&app, &format!("hand-off of {pr}: {done:?}"));
    done
}

/// Reviews you asked for and gave since a day, written as 2026-01-31. Shown to you and sent nowhere.
#[tauri::command(async)]
fn asked_and_given(app: AppHandle, since: String) -> Result<given::Given, String> {
    given::look(&config(&app)?, &since)
}
