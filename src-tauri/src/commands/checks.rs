//! The checks of a PR and their logs.

use crate::{
    app::{ours, sent},
    checks, feature,
    pr::PrRef,
};
use serde_json::Value;
use tauri::AppHandle;

feature![checks, check_log, rerun];

#[tauri::command(async)]
fn checks(app: AppHandle, pr: PrRef) -> Result<checks::Checks, String> {
    ours(&app, &pr)?;
    checks::look(&pr)
}

#[tauri::command(async)]
fn check_log(app: AppHandle, pr: PrRef, job: u64) -> Result<Value, String> {
    ours(&app, &pr)?;
    checks::log(&pr, job)
}

#[tauri::command(async)]
fn rerun(app: AppHandle, pr: PrRef) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = checks::rerun(&pr);
    sent(&app, &format!("re-run of failed checks on {pr}"), done)
}
