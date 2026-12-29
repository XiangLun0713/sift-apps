//! What every command builds on: the log, your settings, the window, and who may be asked about what.

use crate::{
    browser,
    closing::Closing,
    config::{Config, Reading},
    links::{self, Link, Spot},
    notify,
    pr::PrRef,
};
use serde::Serialize;
use serde_json::Value;
use std::{
    fs::OpenOptions,
    io::Write,
    path::PathBuf,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Default, Serialize)]
pub struct Shell {
    pub problem: Option<String>,
    pub opened: Option<PrRef>,
    /// The place in that PR that the link points at.
    pub spot: Option<Spot>,
    /// Goes up each time, so the same PR can be opened twice in a row.
    pub opens: u64,
    /// PRs to choose from: all the tabs you sent, or one whose repository you did not allow. `piles` goes up each time.
    pub pile: Vec<Link>,
    pub piles: u64,
    pub syncing: bool,
    /// How many PRs ask for your review in repositories you did not allow. GitHub gives only the number.
    pub missing: Option<u64>,
}

pub type Shared = Mutex<Shell>;

/// One line per event in ~/Library/Logs/dev.sift.desktop/sift.log.
pub fn log(app: &AppHandle, line: &str) {
    let Ok(dir) = app.path().app_log_dir() else {
        return;
    };
    let _ = std::fs::create_dir_all(&dir);
    if let Ok(mut f) = OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("sift.log"))
    {
        let at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        let _ = writeln!(f, "{at} {line}");
    }
}

pub fn update(app: &AppHandle, change: impl FnOnce(&mut Shell)) {
    change(&mut app.state::<Shared>().lock().unwrap());
    let _ = app.emit("changed", ());
}

pub fn reveal(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        app.state::<Closing>().stay();
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn open_pr(app: &AppHandle, link: impl Into<Link>, from: &'static str) {
    let Link { pr, spot } = link.into();
    log(app, &format!("opened {pr} from {from}"));
    update(app, |s| {
        (s.opened, s.spot, s.opens) = (Some(pr), spot, s.opens + 1);
    });
    reveal(app);
}

pub fn config_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("config.json"))
}

pub fn config(app: &AppHandle) -> Result<Config, String> {
    Config::load(&config_file(app)?)
}

/// Any page can open a `sift://` link, so only PRs of repositories you allow are opened at once. You decide about the rest.
pub fn follow_link(app: &AppHandle, link: &str) {
    if link.starts_with("http") {
        return follow_web(app, link);
    }
    match Link::from_sift(link) {
        Some(link) if config(app).is_ok_and(|c| c.has(&link.pr.owner, &link.pr.repo)) => {
            open_pr(app, link, "link");
        }
        Some(link) => offer(app, vec![link]),
        None => {
            if let Some(all) = links::several(link) {
                offer(app, all);
            }
        }
    }
}

/// The folder that holds your checkouts, when you chose one.
pub fn checkouts(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    let folder = config(app)?.code;
    Ok(match folder.strip_prefix("~/") {
        _ if folder.is_empty() => None,
        Some(rest) => Some(app.path().home_dir().map_err(|e| e.to_string())?.join(rest)),
        None => Some(folder.into()),
    })
}

/// Where Sift keeps its own copies of code.
pub fn code_folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(cache.join("code"))
}

/// Only comes in once you let Sift take over links. All that it does not show goes on to your browser, unread.
fn follow_web(app: &AppHandle, link: &str) {
    match Link::from_web(link) {
        Some(at) if config(app).is_ok_and(|c| c.has(&at.pr.owner, &at.pr.repo)) => {
            open_pr(app, at, "web link")
        }
        _ => {
            let (app, link) = (app.clone(), link.to_owned());
            // macOS hands links over on the main thread, which must not wait for another app.
            std::thread::spawn(move || {
                if browser::open(&app, &link).is_err() {
                    log(&app, "a link could not be passed on to the browser");
                }
            });
        }
    }
}

fn offer(app: &AppHandle, pile: Vec<Link>) {
    log(app, &format!("{} links to choose from", pile.len()));
    update(app, |s| (s.pile, s.piles) = (pile, s.piles + 1));
    reveal(app);
}

/// Says no without a name, because this can end up in the log.
pub const NOT_ALLOWED: &str = "This repository is not one you allow in Settings";

pub fn ours(app: &AppHandle, pr: &PrRef) -> Result<(), String> {
    (config(app)?.has(&pr.owner, &pr.repo))
        .then_some(())
        .ok_or_else(|| NOT_ALLOWED.into())
}

/// Nothing goes to Claude for other repositories, or when you turned Claude off.
pub fn may_read(app: &AppHandle, pr: &Value) -> Result<(), String> {
    let c = config(app)?;
    if c.reading == Reading::Off {
        return Err("Claude is off in Settings".into());
    }
    let pr = PrRef::of(pr);
    (c.has(&pr.owner, &pr.repo))
        .then_some(())
        .ok_or_else(|| NOT_ALLOWED.into())
}

/// An alert can be older than your list, so what it names is looked at again before it is opened or logged.
pub fn from_alert(app: &AppHandle, pr: PrRef, later: Option<Result<(), String>>) {
    match (ours(app, &pr), later) {
        (Ok(()), None) => open_pr(app, pr, "alert"),
        (Ok(()), Some(done)) => log(app, &format!("remind later of {pr}: {done:?}")),
        (Err(_), None) => reveal(app),
        (Err(_), Some(_)) => {}
    }
}

/// Logs what was sent, never the text itself.
pub fn sent(app: &AppHandle, what: &str, done: Result<(), String>) -> Result<(), String> {
    log(app, &format!("{what}: {done:?}"));
    done
}

/// Why nobody would see an alert. macOS takes one that it blocks without a word, so it has to be asked first.
fn unheard(says: &str) -> Option<&'static str> {
    match says {
        "denied" => Some(
            "macOS blocks the alerts of Sift. Allow them in System Settings, Notifications, Sift.",
        ),
        "not decided yet" => {
            Some("macOS has not let Sift send alerts yet. Answer its question first.")
        }
        _ => None,
    }
}

/// Works without a real PR, to see whether macOS lets alerts through.
pub fn test_alert_now() -> Result<(), String> {
    if let Some(why) = unheard(notify::permission()) {
        return Err(why.into());
    }
    let pr = PrRef {
        owner: "example".into(),
        repo: "demo".into(),
        number: 1,
    };
    notify::show(&pr, "Test alert", "", "Click me and Sift opens this PR.")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_alert_that_macos_would_drop_is_no_success() {
        assert!(unheard("denied").is_some_and(|e| e.contains("System Settings")));
        assert!(unheard("not decided yet").is_some());
        for fine in ["allowed", "limited", "unknown"] {
            assert_eq!(unheard(fine), None, "{fine}");
        }
    }
}
