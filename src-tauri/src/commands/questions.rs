//! The questions a review is made of.

use crate::{
    ai::Job,
    app::{log, may_read, ours},
    claude::{self, Ask},
    commands::judgement::your_taste,
    feature, github,
    pr::PrRef,
    questions::{self, Unsure},
    store::Store,
};
use serde_json::Value;
use tauri::{AppHandle, State};

feature![questions];

/// `how` is `never`, `once` or `again`. With `never` nothing goes to Claude, so it also works with Claude off.
#[tauri::command(async)]
fn questions(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Value,
    own: bool,
    unsure: Vec<Unsure>,
    how: String,
) -> Result<Value, String> {
    let how = match &*how {
        "again" => Ask::Again,
        "once" => Ask::Once,
        _ => Ask::Never,
    };
    if how == Ask::Never {
        ours(&app, &PrRef::of(&pr))?;
    } else {
        may_read(&app, &pr, Job::Read)?;
    }
    let files = github::files(&store, &pr)?;
    let taste = your_taste(&app)?;
    let done = questions::questions(&store, &pr, &files, own, &unsure, &taste, how);
    if !matches!(done, Ok((_, false))) {
        let usd = done.as_ref().map(|(q, _)| q["usd"].as_f64());
        log(
            &app,
            &format!("questions about {}: {usd:?}", claude::name(&pr)),
        );
    }
    done.map(|(questions, _)| questions)
}
