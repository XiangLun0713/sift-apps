//! Sift itself: its state, its settings and what it opens.

use crate::{
    ai,
    app::{Shared, Shell, config, config_file, log, test_alert_now},
    browser,
    claude::Reader,
    config::{self, Config},
    feature, hear, login, notify,
    poll::{self, Later, SYNCED, poll},
    setup,
    store::Store,
    terminal,
};
use serde::Serialize;
use std::thread;
use tauri::{AppHandle, Emitter, Manager, State};

feature![
    status,
    settings,
    save_settings,
    setup_state,
    check_now,
    browse,
    test_alert,
    set_at_login,
    who_does_what
];

#[derive(Serialize)]
struct Status {
    #[serde(flatten)]
    shell: Shell,
    /// When GitHub last answered, in seconds.
    synced_at: Option<u64>,
    /// The next check, when it is not simply a few minutes away.
    later: Option<Later>,
    /// GitHub does not let this sign-in read notifications, although you want to hear sooner.
    deaf: bool,
    version: String,
    alerts: &'static str,
    reading: usize,
    at_login: bool,
}

#[tauri::command(async)]
fn status(app: AppHandle, shell: State<'_, Shared>, store: State<'_, Store>) -> Status {
    let shell = shell.lock().unwrap().clone();
    Status {
        shell,
        synced_at: store.get(SYNCED).and_then(|s| s.parse().ok()),
        later: poll::later(&app),
        deaf: hear::deaf(),
        version: app.package_info().version.to_string(),
        alerts: notify::permission(),
        reading: app
            .state::<Reader>()
            .left
            .load(std::sync::atomic::Ordering::SeqCst),
        at_login: app.path().home_dir().is_ok_and(|h| login::is_on(&h)),
    }
}

#[tauri::command(async)]
fn who_does_what(app: AppHandle) -> Result<Vec<ai::Does>, String> {
    Ok(ai::who_does_what(config(&app)?.ai.as_ref()))
}

#[tauri::command(async)]
fn settings(app: AppHandle) -> Result<Config, String> {
    config(&app)
}

#[tauri::command(async)]
fn save_settings(app: AppHandle, next: Config) -> Result<(), String> {
    let before = config(&app).unwrap_or_default();
    let next = next.after(&before);
    next.save(&config_file(&app)?)?;
    config::speak_as(&next);
    log(&app, "settings saved");
    let other_list = before.owners != next.owners || before.repos != next.repos;
    if other_list {
        app.state::<Shared>().lock().unwrap().missing = None;
    }
    let _ = app.emit("changed", ());
    if !next.terminal {
        terminal::shut(&app)?;
    }
    if other_list || before.reading != next.reading || before.ai != next.ai {
        thread::spawn(move || poll(&app));
    }
    poll::look();
    Ok(())
}

#[tauri::command(async)]
fn setup_state() -> setup::State {
    setup::look()
}

#[tauri::command(async)]
fn check_now(app: AppHandle) {
    poll(&app);
}

#[tauri::command(async)]
fn browse(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https links open".into());
    }
    browser::open(&app, &url)
}

#[tauri::command(async)]
fn test_alert() -> Result<(), String> {
    test_alert_now()
}

#[tauri::command(async)]
fn set_at_login(app: AppHandle, on: bool) -> Result<(), String> {
    log(&app, &format!("start at login: {on}"));
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    login::set(&home, on)
}
