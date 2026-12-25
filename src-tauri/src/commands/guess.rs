//! The sealed guess about each PR, and its score.

use crate::{
    app::ours,
    feature,
    guess::{self, Decision, Guesses, Opened, Seen},
    pr::PrRef,
    store::Store,
};
use serde::Deserialize;
use tauri::{AppHandle, State};

feature![guesses, decided];

#[derive(Deserialize)]
struct Asked {
    pr: PrRef,
    commit: String,
    facts: Vec<String>,
    looked: bool,
    renew: bool,
}

/// The same name for a PR as `keyOf` gives in the interface.
fn name(pr: &PrRef) -> String {
    format!("{}/{}#{}", pr.owner, pr.repo, pr.number)
}

/// Seals a guess about each PR and says how sure it is, never which way it goes.
#[tauri::command(async)]
fn guesses(app: AppHandle, store: State<'_, Store>, prs: Vec<Asked>) -> Result<Guesses, String> {
    let seen = |a: Asked| {
        ours(&app, &a.pr).map(|()| Seen {
            pr: name(&a.pr),
            code: a.commit,
            facts: a.facts,
            looked: a.looked,
            renew: a.renew,
        })
    };
    let all: Vec<Seen> = prs.into_iter().map(seen).collect::<Result<_, _>>()?;
    guess::guesses(&store, &all)
}

/// Opens the guess, once your review is on GitHub.
#[tauri::command(async)]
fn decided(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    commit: String,
    decision: Decision,
) -> Result<Option<Opened>, String> {
    ours(&app, &pr)?;
    guess::decide(&store, &name(&pr), &commit, decision)
}
