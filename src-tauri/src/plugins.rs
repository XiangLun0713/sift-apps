//! Your plugins: files in a folder on this Mac, and what one of them says about a PR.

mod engine;
mod folder;
mod kept;
mod shape;
mod wall;

use crate::{
    app::{config_file, log, ours},
    feature,
    store::Store,
};
use engine::myself;
pub use engine::ran_as_child;
use folder::{Found, State as Checked};
use kept::{Asked, ROUND, Said};
use serde::Serialize;
use shape::{Adds, Place};
use std::{fs, path::PathBuf, process::Command};
use tauri::{AppHandle, State};

feature![
    plugins,
    save_plugin,
    bring_back_plugin,
    remove_plugin,
    run_plugin,
    run_plugin_on_all,
    open_plugins
];

type Bundled = (&'static str, &'static str, &'static [Place]);

/// Come with Sift, with the places they fill. They are off until you turn them on.
const EXAMPLES: [Bundled; 1] = [(
    "Tagging",
    include_str!("../plugins/tagging.js"),
    &[Place::List, Place::Panel],
)];

/// Came with Sift until 1.1, and are in the marketplace since. Whoever uses one gets it from here as a plugin of their
/// own, because that must also work without GitHub.
const MOVED: [Bundled; 8] = [
    (
        "Missing tests",
        include_str!("../../marketplace/plugins/missing-tests/plugin.ts"),
        &[Place::Panel],
    ),
    (
        "Clock watch",
        include_str!("../../marketplace/plugins/clock-watch/plugin.ts"),
        &[Place::Panel],
    ),
    (
        "Where the lines are",
        include_str!("../../marketplace/plugins/where-the-lines-are/plugin.ts"),
        &[Place::Panel],
    ),
    (
        "No tests in the list",
        include_str!("../../marketplace/plugins/no-tests-in-the-list/plugin.ts"),
        &[Place::List],
    ),
    (
        "Left behind",
        include_str!("../../marketplace/plugins/left-behind/plugin.ts"),
        &[Place::Code],
    ),
    (
        "Largest file",
        include_str!("../../marketplace/plugins/largest-file/plugin.ts"),
        &[Place::Brief],
    ),
    (
        "Worth asking",
        include_str!("../../marketplace/plugins/worth-asking/plugin.ts"),
        &[Place::Comments],
    ),
    (
        "What the checks run on",
        include_str!("../../marketplace/plugins/what-the-checks-run-on/plugin.ts"),
        &[Place::Log],
    ),
];

#[derive(Debug, PartialEq, Serialize)]
struct Plugin {
    name: String,
    /// What you write, with its types.
    source: String,
    /// The plain JavaScript that runs. Empty for a source that Sift has never checked.
    code: String,
    state: Checked,
    /// Where it adds something.
    fills: Vec<Place>,
    /// Why its files cannot be used.
    problem: Option<String>,
}

#[derive(Serialize)]
struct Plugins {
    yours: Vec<Plugin>,
    examples: Vec<Plugin>,
    moved: Vec<Plugin>,
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = config_file(app)?.with_file_name("plugins");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[tauri::command(async)]
fn plugins(app: AppHandle, store: State<'_, Store>) -> Result<Plugins, String> {
    let example = |(name, source, fills): Bundled| Plugin {
        name: name.into(),
        source: source.trim_end().into(),
        // Written without types, so it runs as it is.
        code: source.trim_end().into(),
        state: Checked::Checked,
        fills: fills.into(),
        problem: None,
    };
    let mine = |f: Found| Plugin {
        fills: if f.code.is_empty() {
            vec![]
        } else {
            kept::fills_of(&store, &f.code, myself)
        },
        name: f.name,
        source: f.source,
        code: f.code,
        state: f.state,
        problem: f.problem,
    };
    let yours = folder::all(&folder(&app)?)?.into_iter().map(mine).collect();
    Ok(Plugins {
        yours,
        examples: EXAMPLES.map(example).into(),
        moved: MOVED.map(example).into(),
    })
}

/// `source` was checked in the window, which also made `code` of it. What `code` can do has the same limits as ever.
#[tauri::command(async)]
fn save_plugin(
    app: AppHandle,
    name: String,
    source: String,
    code: String,
    was: Option<String>,
) -> Result<(), String> {
    folder::save(&folder(&app)?, &name, &source, &code, was.as_deref())
}

/// Undoes a removal. The files are as they were, so one that was not checked is not checked now either.
#[tauri::command(async)]
fn bring_back_plugin(
    app: AppHandle,
    name: String,
    source: String,
    code: String,
    state: Checked,
) -> Result<(), String> {
    folder::bring_back(&folder(&app)?, &name, &source, &code, state)
}

#[tauri::command(async)]
fn remove_plugin(app: AppHandle, name: String) -> Result<(), String> {
    folder::remove(&folder(&app)?, &name)
}

/// Runs it now, unless it has already spoken about this PR as it is. `keep` is false for code you are still writing.
#[tauri::command(async)]
fn run_plugin(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Asked,
    code: String,
    keep: bool,
) -> Result<Adds, String> {
    ours(&app, &pr.pr)?;
    kept::one(&store, &code, &pr, keep, myself)
}

/// Runs one plugin on many PRs, one after another. Null stands for a PR whose turn did not come, so ask again for those.
#[tauri::command(async)]
fn run_plugin_on_all(
    app: AppHandle,
    store: State<'_, Store>,
    prs: Vec<Asked>,
    code: String,
) -> Result<Vec<Option<Said>>, String> {
    for asked in &prs {
        ours(&app, &asked.pr)?;
    }
    let may = |asked: &Asked| ours(&app, &asked.pr);
    Ok(kept::all(&store, &code, &prs, may, myself, ROUND))
}

#[tauri::command(async)]
fn open_plugins(app: AppHandle) -> Result<(), String> {
    log(&app, "opened the plugins folder");
    Command::new("/usr/bin/open")
        .arg(folder(&app)?)
        .status()
        .map(|_| ())
        .map_err(|e| e.to_string())
}
