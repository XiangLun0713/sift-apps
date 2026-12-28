//! Your own work: the drafts of your reviews, and marks of what you decided. It stays in the database on this Mac.

use crate::{
    app::{config, ours},
    config::Config,
    feature,
    pr::{PrRef, repository_in},
    store::Store,
};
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
fn readable(store: &Store, config: &Config) -> Result<Value, String> {
    let (mut drafts, mut unreadable) = (Map::new(), Vec::new());
    for (pr, text) in store.drafts()? {
        // It stays stored, and is there again once you allow the repository.
        if !repository_in(&pr).is_some_and(|(owner, name)| config.has(owner, name)) {
            continue;
        }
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
fn drafts(app: AppHandle, store: State<'_, Store>) -> Result<Value, String> {
    readable(&store, &config(&app)?)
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
        let acme = Config {
            owners: vec!["acme".into()],
            ..Config::default()
        };
        let first = readable(&s, &acme).unwrap();
        assert_eq!(first["unreadable"], json!(["acme/web#2", "acme/web#3"]));
        assert_eq!(first["drafts"].as_object().unwrap().len(), 1);
        // A new draft of that PR leaves the old one alone.
        s.save_draft("acme/web#2", Some(good)).unwrap();
        s.save_draft("acme/web#2", None).unwrap();
        assert_eq!(s.drafts_aside(), ["{ broken", "{}"]);
        assert_eq!(readable(&s, &acme).unwrap()["unreadable"], json!([]));
    }

    #[test]
    fn a_draft_waits_while_its_repository_is_not_allowed() {
        let s = Store::memory();
        let good = r#"{"verdict":"COMMENT","notes":[]}"#;
        s.save_draft("acme/web#1", Some(good)).unwrap();
        s.save_draft("acme/secret#1", Some(good)).unwrap();
        s.save_draft("acme/secret#2", Some("{ broken")).unwrap();
        let shown = |repos: &[&str]| {
            let c = Config {
                repos: Some(repos.iter().map(|r| r.to_string()).collect()),
                ..Config::default()
            };
            readable(&s, &c).unwrap()
        };
        let now = shown(&["acme/web"]);
        assert!(now["drafts"]["acme/web#1"].is_object());
        assert!(!now.to_string().contains("secret") && s.drafts_aside().is_empty());
        assert!(shown(&["acme/secret"])["drafts"]["acme/secret#1"].is_object());
    }
}
