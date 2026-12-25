//! Your own work: the drafts of your reviews, and marks of what you decided. It stays in the database on this Mac.

use crate::{app::ours, feature, pr::PrRef, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use tauri::{AppHandle, State};

feature![drafts, save_draft, bring_drafts, mark];

/// The same name for a PR as `keyOf` gives in the interface.
fn name(pr: &PrRef) -> String {
    format!("{}/{}#{}", pr.owner, pr.repo, pr.number)
}

/// Every draft, and the PRs whose draft cannot be read. Such a draft is set aside, so that the others still open and a
/// new one never writes over it.
fn readable(store: &Store) -> Result<Value, String> {
    let (mut drafts, mut unreadable) = (Map::new(), Vec::new());
    for (pr, text) in store.drafts()? {
        match serde_json::from_str::<Value>(&text) {
            Ok(d) if d["notes"].is_array() && d["verdict"].is_string() => {
                drafts.insert(pr, d);
            }
            _ => {
                store.set_draft_aside(&pr)?;
                unreadable.push(pr);
            }
        }
    }
    Ok(json!({ "drafts": drafts, "unreadable": unreadable }))
}

#[tauri::command(async)]
fn drafts(store: State<'_, Store>) -> Result<Value, String> {
    readable(&store)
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_unreadable_draft_is_kept_aside_and_the_others_open() {
        let s = Store::memory();
        let good = r#"{"verdict":"COMMENT","notes":[]}"#;
        for (pr, text) in [
            ("acme/web#1", good),
            ("acme/web#2", "{ broken"),
            ("acme/web#3", "{}"),
        ] {
            s.save_draft(pr, Some(text)).unwrap();
        }
        let first = readable(&s).unwrap();
        assert_eq!(first["unreadable"], json!(["acme/web#2", "acme/web#3"]));
        assert_eq!(first["drafts"].as_object().unwrap().len(), 1);
        // A new draft of that PR leaves the old one alone.
        s.save_draft("acme/web#2", Some(good)).unwrap();
        s.save_draft("acme/web#2", None).unwrap();
        assert_eq!(s.drafts_aside(), ["{ broken", "{}"]);
        assert_eq!(readable(&s).unwrap()["unreadable"], json!([]));
    }
}
