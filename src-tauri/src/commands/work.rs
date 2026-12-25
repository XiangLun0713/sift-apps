//! Your own work: the drafts of your reviews, and marks of what you decided. It stays in the database on this Mac.

use crate::{app::ours, feature, pr::PrRef, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use tauri::{AppHandle, State};

feature![drafts, save_draft, bring_drafts, mark];

/// The same name for a PR as `keyOf` gives in the interface.
fn name(pr: &PrRef) -> String {
    format!("{}/{}#{}", pr.owner, pr.repo, pr.number)
}

/// One that cannot be read is an error, so it is never taken for no draft and written over.
#[tauri::command(async)]
fn drafts(store: State<'_, Store>) -> Result<Map<String, Value>, String> {
    let read = |(pr, text): (String, String)| match serde_json::from_str(&text) {
        Ok(draft) => Ok((pr, draft)),
        Err(e) => Err(format!("The draft of {pr}: {e}")),
    };
    store.drafts()?.into_iter().map(read).collect()
}

#[tauri::command(async)]
fn save_draft(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    draft: Option<Value>,
) -> Result<(), String> {
    ours(&app, &pr)?;
    store.save_draft(&name(&pr), draft.map(|d| d.to_string()).as_deref())
}

/// Drafts were once kept by the window. They are named as `keyOf` names them.
#[tauri::command(async)]
fn bring_drafts(store: State<'_, Store>, old: Map<String, Value>) -> Result<(), String> {
    let old: Vec<_> = old.into_iter().map(|(pr, d)| (pr, d.to_string())).collect();
    store.bring_drafts(&old)
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum What {
    Approve,
    Keep,
    Drop,
    Edit,
}

/// `note` is the comment that was kept, dropped or edited. Approving has none.
#[derive(Deserialize)]
struct Mark {
    what: What,
    note: Option<Note>,
}
#[derive(Deserialize, Serialize)]
struct Note {
    path: Option<String>,
    was: String,
    text: String,
}

/// Remembers what you decided on this commit. The log does not mention it.
#[tauri::command(async)]
fn mark(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    commit: String,
    marks: Vec<Mark>,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let row = |m: &Mark| {
        let what = match m.what {
            What::Approve => "approve",
            What::Keep => "keep",
            What::Drop => "drop",
            What::Edit => "edit",
        };
        (
            what,
            m.note.as_ref().and_then(|n| serde_json::to_string(n).ok()),
        )
    };
    store.mark(
        &name(&pr),
        &commit,
        &marks.iter().map(row).collect::<Vec<_>>(),
    )
}
