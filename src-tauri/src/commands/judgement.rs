//! What Sift takes from your own decisions. Here: the PRs it still has, to try a script on.

use crate::{
    app::{config, ours},
    feature, github,
    pr::PrRef,
    store::Store,
};
use serde::Serialize;
use tauri::{AppHandle, State};

feature![past_prs, past_files];

#[derive(Debug, PartialEq, Serialize)]
struct Known {
    #[serde(flatten)]
    pr: PrRef,
    commit: String,
}

/// Every PR once, at the newest version that was stored.
fn known(store: &Store, has: impl Fn(&str) -> bool) -> Result<Vec<Known>, String> {
    let mut all: Vec<Known> = Vec::new();
    for name in store.names("files")? {
        let Some((pr, commit)) = github::from_files_key(&name) else {
            continue;
        };
        if has(&pr.owner) {
            all.retain(|k| k.pr != pr);
            all.push(Known { pr, commit });
        }
    }
    Ok(all)
}

#[tauri::command(async)]
fn past_prs(app: AppHandle, store: State<'_, Store>) -> Result<Vec<Known>, String> {
    let config = config(&app)?;
    known(&store, |owner| config.has(owner))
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
        let found = known(&s, |owner| owner == "acme").unwrap();
        assert_eq!(found, [of(2, "one"), of(1, "new")]);
        let key = github::files_key_of(&found[1].pr, "new");
        assert_eq!(s.peek(&key).unwrap().as_deref(), Some("[]"));
    }
}
