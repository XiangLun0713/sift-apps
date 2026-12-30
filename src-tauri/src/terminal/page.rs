//! What the page of the terminal can ask for. No other window has these commands, see `who.rs`.

use super::{News, Terminal, is_on, settle, shells, stand, tell};
use crate::{app::ours, feature, handoff::branch};
use serde::{Deserialize, Serialize};
use shells::{Shell, Size};
use std::sync::{Arc, atomic::Ordering};
use tauri::{
    AppHandle, Emitter, Manager, State,
    ipc::{Channel, InvokeResponseBody},
};

feature![
    terminal_hear,
    terminal_look,
    terminal_start,
    terminal_write,
    terminal_size,
    terminal_took,
    terminal_branch,
    terminal_runs,
    terminal_end,
    terminal_pass
];

/// The page asks once when it starts. After that it is told.
#[tauri::command(async)]
fn terminal_hear(app: AppHandle, terminal: State<'_, Terminal>, out: Channel<News>) {
    // A page that starts again does not know the shells of the one before, and nobody could close them.
    terminal.end_all();
    terminal.now().hears(out);
    tell(&app);
    let _ = settle(&app);
}

/// Your copy can be there by now, or on another branch.
#[tauri::command]
fn terminal_look(app: AppHandle) {
    super::look(&app);
}

#[derive(Serialize)]
struct Started {
    id: u64,
    repo: String,
    folder: String,
    branch: String,
    author: Option<String>,
    known: bool,
}

/// Runs only when you click or type in the terminal. `n` says which PR the page was showing then, and `own` that you
/// want the folder of the PR and not your copy.
#[tauri::command(async)]
fn terminal_start(
    app: AppHandle,
    terminal: State<'_, Terminal>,
    n: u64,
    own: bool,
    size: Size,
    out: Channel<InvokeResponseBody>,
) -> Result<Started, String> {
    // Held until the shell is on the list, so none can start while the terminal is turned off.
    let mut shells = terminal.shells();
    if !is_on(&app) {
        return Err(super::OFF.into());
    }
    let (pr, place, whose) = terminal.now().place(n, own)?;
    ours(&app, &pr)?;
    if !place.folder.is_dir() {
        return Err("The folder is gone".into());
    }
    let repo = super::name(&pr);
    if shells.iter().any(|s| s.repo == repo && !s.has_ended()) {
        return Err("There is a shell for this repository already".into());
    }
    let id = terminal.last.fetch_add(1, Ordering::SeqCst);
    let handle = app.clone();
    let shell = Shell::start(
        (id, &repo),
        &place.folder,
        size,
        move |part| out.send(InvokeResponseBody::Raw(part)).is_ok(),
        move || (handle.state::<Terminal>().now()).send(News::Ended { id }),
    )?;
    shells.retain(|s| s.repo != repo);
    shells.push(shell);
    Ok(Started {
        id,
        repo,
        folder: super::short(&app, &place.folder),
        branch: branch(&place.folder),
        author: whose.author,
        known: whose.known,
    })
}

fn shell(terminal: &Terminal, id: u64) -> Result<Arc<Shell>, String> {
    let shells = terminal.shells();
    let found = shells.iter().find(|s| s.id == id).cloned();
    found.ok_or_else(|| "The shell is closed".into())
}

/// What you typed or pasted, and what a program asked the terminal itself, such as where the cursor is.
#[tauri::command]
fn terminal_write(terminal: State<'_, Terminal>, id: u64, text: String) -> Result<(), String> {
    shell(&terminal, id)?.write(text)
}

#[tauri::command]
fn terminal_size(terminal: State<'_, Terminal>, id: u64, size: Size) -> Result<(), String> {
    shell(&terminal, id)?.resize(size)
}

/// How much of the text the page has drawn.
#[tauri::command]
fn terminal_took(terminal: State<'_, Terminal>, id: u64, bytes: usize) {
    if let Ok(shell) = shell(&terminal, id) {
        shell.took(bytes);
    }
}

#[tauri::command(async)]
fn terminal_branch(terminal: State<'_, Terminal>, id: u64) -> Result<String, String> {
    Ok(branch(&shell(&terminal, id)?.folder))
}

/// What runs in it now. Sift types no line into a program.
#[tauri::command(async)]
fn terminal_runs(terminal: State<'_, Terminal>, id: u64) -> Result<Vec<String>, String> {
    Ok(shell(&terminal, id)?.runs())
}

/// Ends a shell and all that runs in it. When something does and you are not `sure`, it ends nothing and names that.
#[tauri::command(async)]
fn terminal_end(terminal: State<'_, Terminal>, id: u64, sure: bool) -> Result<Vec<String>, String> {
    let shell = shell(&terminal, id)?;
    let runs = if sure { vec![] } else { shell.runs() };
    if runs.is_empty() {
        shells::end(std::slice::from_ref(&shell));
        terminal.shells().retain(|s| s.id != id);
    }
    Ok(runs)
}

/// The few things the terminal passes on to Sift. None of them decides anything there.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Pass {
    /// The keyboard goes back to the PR.
    Back,
    /// ⌘K.
    Search,
    /// Where you choose the folder with your checkouts.
    Settings,
    /// ⌘J. The keyboard stays: only the main page knows whether the terminal goes away with it.
    Fold,
}

#[tauri::command]
fn terminal_pass(app: AppHandle, what: Pass) -> Result<(), String> {
    // First, so that Sift knows it before it gets the next key.
    app.emit_to("main", "terminal", what)
        .map_err(|e| e.to_string())?;
    if what == Pass::Fold {
        return Ok(());
    }
    stand::give_keys(&app, "main").map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_passes_on_only_these_four() {
        for (text, what) in [
            ("back", Pass::Back),
            ("search", Pass::Search),
            ("settings", Pass::Settings),
            ("fold", Pass::Fold),
        ] {
            assert_eq!(serde_json::from_value::<Pass>(text.into()).ok(), Some(what));
        }
        for wrong in ["approve", "merge", "post", "keep", "Back", ""] {
            assert!(
                serde_json::from_value::<Pass>(wrong.into()).is_err(),
                "{wrong}"
            );
        }
    }
}
