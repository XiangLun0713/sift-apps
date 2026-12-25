//! Turning a question into filters for the search.

use crate::{
    app::{config, log},
    feature, find,
    store::Store,
};
use serde_json::Value;
use tauri::{AppHandle, State};

feature![find_filters];

/// Runs only when you ask for it. The log keeps the price, never the question.
#[tauri::command(async)]
fn find_filters(
    app: AppHandle,
    store: State<'_, Store>,
    question: String,
) -> Result<Value, String> {
    let (said, asked) = find::filters(&store, &config(&app)?, &question)?;
    if asked {
        log(&app, &format!("filters for a question: {}", said["usd"]));
    }
    Ok(said)
}
