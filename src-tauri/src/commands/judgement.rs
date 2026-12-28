//! What Sift takes from your own decisions: the PRs it still has, to try a script on, and what you care about.

use crate::{
    app::{config, log, ours},
    config::Reading,
    feature, github,
    pr::{PrRef, repository_in},
    scars,
    store::Store,
    taste,
};
use serde::Serialize;
use serde_json::{Value, json};
use tauri::{AppHandle, Manager, State};

feature![
    past_prs,
    past_files,
    taste_page,
    save_taste,
    suggest_taste,
    scars_page
];

#[derive(Debug, PartialEq, Serialize)]
struct Known {
    #[serde(flatten)]
    pr: PrRef,
    commit: String,
}

/// Every PR once, at the newest version that was stored.
fn known(store: &Store, has: impl Fn(&PrRef) -> bool) -> Result<Vec<Known>, String> {
    let mut all: Vec<Known> = Vec::new();
    for name in store.names("files")? {
        let Some((pr, commit)) = github::from_files_key(&name) else {
            continue;
        };
        if has(&pr) {
            all.retain(|k| k.pr != pr);
            all.push(Known { pr, commit });
        }
    }
    Ok(all)
}

#[tauri::command(async)]
fn past_prs(app: AppHandle, store: State<'_, Store>) -> Result<Vec<Known>, String> {
    let config = config(&app)?;
    known(&store, |pr| config.has(&pr.owner, &pr.repo))
}

/// Only what is stored, so trying a script never asks GitHub.
#[tauri::command(async)]
fn past_files(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    commit: String,
) -> Result<Option<String>, String> {
    ours(&app, &pr)?;
    store.peek(&github::files_key_of(&pr, &commit))
}

/// Beside your settings, and never in the log.
fn taste_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("taste.md"))
}

pub fn your_taste(app: &AppHandle) -> Result<Vec<String>, String> {
    taste::read(&taste_file(app)?)
}

/// What you did with Claude's comments, only on PRs of repositories you still allow.
fn decisions(app: &AppHandle, store: &Store) -> Result<Vec<taste::Decision>, String> {
    let config = config(app)?;
    let mut all = store.decisions()?;
    all.retain(|(pr, ..)| repository_in(pr).is_some_and(|(owner, name)| config.has(owner, name)));
    Ok(all)
}

#[tauri::command(async)]
fn taste_page(app: AppHandle, store: State<'_, Store>) -> Result<Value, String> {
    let decided = decisions(&app, &store)?.len();
    Ok(json!({ "lines": your_taste(&app)?, "decided": decided, "enough": taste::ENOUGH }))
}

#[tauri::command(async)]
fn save_taste(app: AppHandle, lines: Vec<String>) -> Result<Vec<String>, String> {
    taste::save(&taste_file(&app)?, &lines)
}

/// `no` holds the lines you turned down.
#[tauri::command(async)]
fn suggest_taste(
    app: AppHandle,
    store: State<'_, Store>,
    no: Vec<String>,
) -> Result<Value, String> {
    if config(&app)?.reading == Reading::Off {
        return Err("Claude is off in Settings".into());
    }
    let done = taste::suggest(&store, &decisions(&app, &store)?, &your_taste(&app)?, &no);
    if !matches!(done, Ok((_, false))) {
        let usd = done.as_ref().map(|(s, _)| s["usd"].as_f64());
        log(&app, &format!("suggested lines for your page: {usd:?}"));
    }
    done.map(|(suggested, _)| suggested)
}

/// Which of your approvals came back. Asks GitHub nothing: that is done with the check every few minutes.
#[tauri::command(async)]
fn scars_page(app: AppHandle, store: State<'_, Store>) -> Result<scars::Page, String> {
    let config = config(&app)?;
    scars::page(&store, |pr| config.has(&pr.owner, &pr.repo))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pr_is_tried_once_and_only_when_its_owner_is_yours() {
        let s = Store::memory();
        for name in [
            "files:acme/web#1@old",
            "files:acme/web#2@one",
            "files:globex/web#1@one",
            "files:acme/web#1@new",
            "files:broken",
        ] {
            s.put(name, "[]").unwrap();
        }
        let of = |number: u64, commit: &str| Known {
            pr: PrRef {
                owner: "acme".into(),
                repo: "web".into(),
                number,
            },
            commit: commit.into(),
        };
        let found = known(&s, |pr| pr.owner == "acme").unwrap();
        assert_eq!(found, [of(2, "one"), of(1, "new")]);
        let key = github::files_key_of(&found[1].pr, "new");
        assert_eq!(s.peek(&key).unwrap().as_deref(), Some("[]"));
    }
}
