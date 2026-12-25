//! Who else uses a name in the code of a PR.

use crate::{
    app::{checkouts, code_folder, log, ours},
    claude, code, feature, github, handoff,
    pr::PrRef,
    store::Store,
    uses,
};
use serde_json::Value;
use tauri::{AppHandle, State};

feature![who_uses, get_code];

/// Null when the code is not on this Mac.
#[tauri::command(async)]
fn who_uses(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    commit: String,
    base: String,
    name: String,
) -> Result<Option<uses::Found>, String> {
    ours(&app, &pr)?;
    if !uses::is_word(&name) || !github::is_commit(&commit) {
        return Err("This is not a name in the code".into());
    }
    let sifts = code::store_of(&code_folder(&app)?, &pr.owner, &pr.repo);
    let yours = checkouts(&app)?.and_then(|dir| handoff::checkout(&store, &dir, &pr).ok());
    Ok(uses::find(&sifts, yours.as_deref(), &commit, &base, &name))
}

/// Fetches the code of a PR into Sift's own folder, when you ask for it. Claude is not involved.
#[tauri::command(async)]
fn get_code(app: AppHandle, trees: State<'_, code::Trees>, pr: Value) -> Result<(), String> {
    let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
    let named = PrRef {
        owner: text(&pr["repository"]["owner"]["login"]),
        repo: text(&pr["repository"]["name"]),
        number: pr["number"].as_u64().unwrap_or_default(),
    };
    ours(&app, &named)?;
    let done = trees.with(&code_folder(&app)?, &pr, |_| Ok(()));
    log(&app, &format!("code of {}: {done:?}", claude::name(&pr)));
    done
}
