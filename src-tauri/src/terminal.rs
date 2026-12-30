//! A terminal in the folder of the PR you are on. It is off until you turn it on in Settings.
//!
//! Only the keyboard of the person at this Mac reaches a shell. The commands that start, write to, read or end one
//! belong to the page of the terminal, which is not the main page and shows nothing that others wrote but the output
//! of your own commands. The main page says where the terminal stands, whether it shows, and for which PR.

use crate::{
    about::{About, about},
    app::{checkouts, config, log, ours},
    feature,
    pr::PrRef,
    store::Store,
};
use folder::{Found, Place};
use now::{At, Here, Look, News, Now, Page, Shown, Told};
use shells::Shell;
use std::{
    path::Path,
    sync::{Arc, Mutex, MutexGuard, atomic::AtomicU64},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State};

mod folder;
mod now;
pub mod page;
pub mod serve;
mod shells;
#[cfg_attr(not(target_os = "macos"), path = "linux/stand.rs")]
mod stand;
pub mod typed;

feature![stand_terminal, go_to_terminal];

/// The name of its page, its window and its address.
pub const WINDOW: &str = "terminal";
const OFF: &str = "The terminal is off in Settings";

/// The shells, and what the main page last said about the panel.
#[derive(Default)]
pub struct Terminal {
    now: Mutex<Now>,
    shells: Mutex<Vec<Arc<Shell>>>,
    last: AtomicU64,
}

impl Terminal {
    fn now(&self) -> MutexGuard<'_, Now> {
        self.now.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn shells(&self) -> MutexGuard<'_, Vec<Arc<Shell>>> {
        self.shells.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn end_all(&self) {
        let all = std::mem::take(&mut *self.shells());
        shells::end(&all);
    }
}

/// Also when the settings cannot be read, it is off.
fn is_on(app: &AppHandle) -> bool {
    config(app).is_ok_and(|c| c.terminal)
}

/// Looked at before any command runs. While the terminal is off, none of its commands does anything.
pub fn refusal(app: &AppHandle, command: &str) -> Option<String> {
    let of_it = [
        FEATURE.commands,
        typed::FEATURE.commands,
        page::FEATURE.commands,
    ]
    .concat();
    (of_it.contains(&command) && !is_on(app)).then(|| OFF.into())
}

fn name(pr: &PrRef) -> String {
    format!("{}/{}", pr.owner, pr.repo).to_lowercase()
}

fn short(app: &AppHandle, folder: &Path) -> String {
    folder::short(folder, app.path().home_dir().ok().as_deref())
}

fn told(app: &AppHandle, here: &Here) -> Told {
    let shown = |p: &Place| Shown {
        folder: short(app, &p.folder),
        branch: p.branch.clone(),
    };
    let found = here.found.as_ref().and_then(|f| f.as_ref().ok());
    Told {
        n: here.n,
        repo: name(&here.pr),
        number: here.pr.number,
        author: here.about.author.clone(),
        known: here.about.known,
        yours: found.map(|f| shown(&f.yours)),
        own: found.and_then(|f| f.own.as_ref()).map(shown),
        problem: here.found.as_ref().and_then(|f| f.as_ref().err()).cloned(),
    }
}

/// Tells the page what is new for it. Where it stands is not, it sees that itself.
fn tell(app: &AppHandle) {
    let terminal = app.state::<Terminal>();
    let mut now = terminal.now();
    let news = News::Now {
        shows: now.visible().is_some(),
        look: now.look,
        here: now.here.as_ref().map(|h| Box::new(told(app, h))),
    };
    if now.out.is_some() && now.last.as_ref() != Some(&news) {
        now.send(news.clone());
        now.last = Some(news);
    }
    if let Some(line) = now.typed() {
        now.send(line);
    }
}

fn found(app: &AppHandle, pr: &PrRef) -> (About, Result<Found, String>) {
    let store = app.state::<Store>();
    let about = about(&store, pr);
    let found = checkouts(app)
        .and_then(|all| {
            all.ok_or_else(|| "Choose the folder with your checkouts in Settings first".into())
        })
        .and_then(|all| folder::find(&store, &all, pr, &about));
    (about, found)
}

/// Looks for the folder of the PR you are on. You may only pass over it, so this waits a moment first.
fn look(app: &AppHandle) {
    let n = {
        let state = app.state::<Terminal>();
        let mut now = state.now();
        now.looks += 1;
        now.looks
    };
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(150));
        let state = app.state::<Terminal>();
        let pr = {
            let now = state.now();
            if now.looks != n {
                return;
            }
            now.here.as_ref().map(|h| h.pr.clone())
        };
        let Some(pr) = pr else { return };
        let (about, found) = found(&app, &pr);
        if let Some(here) = state.now().here.as_mut().filter(|h| h.pr == pr) {
            (here.about, here.found) = (about, Some(found));
        }
        tell(&app);
    });
}

/// Every key the main page still got came before this word, so it knows when the next one is its own again.
fn hand_keys(app: &AppHandle) -> tauri::Result<()> {
    stand::give_keys(app, WINDOW)?;
    app.emit_to("main", "terminal", "there")
}

/// The keyboard goes back without you asking for it. The main page is told first, because you may still be typing, and a
/// letter of a command could be a key of Sift.
fn take_keys(app: &AppHandle) {
    if stand::has_keys(app).unwrap_or(false) {
        let _ = app.emit_to("main", "terminal", "gone");
        let _ = stand::give_keys(app, "main");
    }
}

/// How large the inside of Sift's window is.
fn room(app: &AppHandle) -> (f64, f64) {
    let size = app.get_webview_window("main").and_then(|w| {
        let scale = w.scale_factor().ok()?;
        Some(w.inner_size().ok()?.to_logical::<f64>(scale))
    });
    size.map_or((0.0, 0.0), |s| (s.width, s.height))
}

fn settle(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<Terminal>();
    let (page, at, gone) = {
        let now = state.now();
        (now.page, now.drawn(), now.at.is_none())
    };
    if page != Page::Stands {
        return Ok(());
    }
    // Under a sheet it keeps the keyboard, and its page lets no key through. Without a panel nobody could give it back.
    if gone {
        take_keys(app);
    }
    stand::place(app, at).map_err(|e| e.to_string())
}

fn open(app: &AppHandle) {
    app.state::<Terminal>().now().page = Page::Opening;
    let app = app.clone();
    thread::spawn(move || {
        let opened = stand::open(&app);
        let state = app.state::<Terminal>();
        let keys = {
            let mut now = state.now();
            now.page = if opened.is_ok() {
                Page::Stands
            } else {
                Page::None
            };
            std::mem::take(&mut now.keys) && now.visible().is_some()
        };
        if let Err(why) = opened {
            return log(&app, &format!("the terminal could not open: {why}"));
        }
        // You may have turned it off meanwhile.
        if !is_on(&app) {
            let _ = shut(&app);
            return;
        }
        let _ = settle(&app);
        if keys {
            let _ = hand_keys(&app);
        }
    });
}

/// Where the panel is, or nothing when there is none. `shows` is false while something of Sift stands over it.
/// Runs in the order it is called in, or the terminal would trail behind the edge you drag.
#[tauri::command]
fn stand_terminal(
    app: AppHandle,
    terminal: State<'_, Terminal>,
    at: Option<At>,
    shows: bool,
    look: Look,
    pr: Option<PrRef>,
) -> Result<(), String> {
    if let Some(pr) = &pr {
        ours(&app, pr)?;
    }
    if !look.fits() || at.is_some_and(|at| !at.fits()) {
        return Err("The terminal cannot stand there".into());
    }
    let room = room(&app);
    let (other, first) = {
        let mut now = terminal.now();
        let came = now.at.is_none() && at.is_some();
        (now.at, now.shows, now.look) = (at, shows, look);
        now.room = room;
        let other = now.here.as_ref().map(|h| &h.pr) != pr.as_ref();
        if other {
            now.looks += 1;
            let n = now.looks;
            // It was for the PR you were on.
            now.wanted.take_if(|w| Some(&w.pr) != pr.as_ref());
            now.here = pr.map(|pr| Here {
                n,
                pr,
                about: About::default(),
                found: None,
            });
        }
        let look = at.is_some() && now.here.as_ref().is_some_and(|h| came || h.found.is_none());
        (
            look && (came || other),
            at.is_some() && now.page == Page::None,
        )
    };
    if other {
        self::look(&app);
    }
    tell(&app);
    if first {
        open(&app);
    }
    settle(&app)
}

/// Puts the keyboard in the terminal, for `⌃` and the key above Tab. Without `on` it no longer does, when its page has
/// not opened yet.
#[tauri::command]
fn go_to_terminal(app: AppHandle, terminal: State<'_, Terminal>, on: bool) -> Result<(), String> {
    let room = room(&app);
    let stands = {
        let mut now = terminal.now();
        now.room = room;
        if !on {
            now.keys = false;
            return Ok(());
        }
        if now.visible().is_none() {
            return Err("The terminal does not show".into());
        }
        now.keys = now.page != Page::Stands;
        !now.keys
    };
    if stands {
        hand_keys(&app).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Ends every shell and all that runs in them.
pub fn end_all(app: &AppHandle) {
    app.state::<Terminal>().end_all();
}

/// Turned off: no shell, no page and no window is left.
pub fn shut(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<Terminal>();
    state.end_all();
    let stood = {
        let mut now = state.now();
        let page = now.page;
        // One that still opens looks at the settings when it is done.
        *now = Now {
            page: if page == Page::Opening {
                page
            } else {
                Page::None
            },
            looks: now.looks + 1,
            ..Now::default()
        };
        page == Page::Stands
    };
    if stood {
        take_keys(app);
        stand::close(app).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
