//! The second judgement of risk, for the page of your own record and nothing else.

use crate::{
    ai::Job,
    app::{config, log, may_read, ours},
    claude, feature, github, poll,
    pr::PrRef,
    store::Store,
    weigh::{self, First, Truer, Weighed},
};
use serde_json::Value;
use tauri::{AppHandle, State};

feature![weigh, weighed, set_truer];

/// Asks Claude once for each version of the code. The window calls this only while you have it turned on. `alone` says
/// that Sift asks by itself. In an hour that is off it then asks nothing, and says so with false.
#[tauri::command(async)]
fn weigh(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Value,
    first: First,
    alone: bool,
) -> Result<bool, String> {
    may_read(&app, &pr, Job::Read)?;
    if alone && poll::quiet(&app) {
        return Ok(false);
    }
    let files = github::files(&store, &pr)?;
    let done = weigh::answers(&store, &pr, &files);
    if !matches!(done, Ok((_, false))) {
        let usd = done.as_ref().map(|(a, _)| a["usd"].as_f64());
        log(
            &app,
            &format!("second judgement of {}: {usd:?}", claude::name(&pr)),
        );
    }
    weigh::note(&store, &pr, &files, &first, &done?.0).map(|()| true)
}

#[tauri::command(async)]
fn weighed(app: AppHandle, store: State<'_, Store>) -> Result<Vec<Weighed>, String> {
    let config = config(&app)?;
    weigh::all(&store, |owner, name| config.has(owner, name))
}

#[tauri::command(async)]
fn set_truer(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    code: String,
    truer: Option<Truer>,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let name = format!("{}/{}#{}", pr.owner, pr.repo, pr.number);
    weigh::decide(&store, &name, &code, truer)
}
