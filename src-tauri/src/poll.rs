//! The check with GitHub every few minutes, and what follows from it: alerts, and Claude reading what is new.

use crate::{
    after,
    ai::{self, Job},
    alerts, allowed,
    app::{Shared, config, log, may_read, update},
    changes, clash,
    claude::Reader,
    config::{Config, Reading},
    find, github, hear, notify, repos, scars,
    store::Store,
};
use serde_json::Value;
use std::{
    sync::{
        Condvar, Mutex, MutexGuard,
        atomic::{AtomicBool, Ordering::SeqCst},
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager};
use times::Last;

pub use times::{Later, Times};

pub mod limit;
#[cfg_attr(not(target_os = "macos"), path = "linux/poll.rs")]
mod mac;
mod times;

const TICK: Duration = Duration::from_secs(10);

static LAST: Mutex<Option<Last>> = Mutex::new(None);
/// Whether any part of the main window can be seen.
static SEEN: AtomicBool = AtomicBool::new(false);
/// You came back to the window since the last look.
static BACK: AtomicBool = AtomicBool::new(false);
static NUDGED: (Mutex<bool>, Condvar) = (Mutex::new(false), Condvar::new());

pub fn seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

fn last() -> Option<Last> {
    *LAST.lock().unwrap_or_else(|e| e.into_inner())
}

fn times(app: &AppHandle) -> Times {
    config(app).map(|c| c.sync).unwrap_or_default()
}

/// An hour that is off: no alert, and Claude reads nothing by itself. Both follow with the next check of an hour that is on.
pub fn quiet(app: &AppHandle) -> bool {
    times(app).quiet(seconds(), mac::zone())
}

/// Whether Sift asks nothing by itself now, because of the hour or because its window is out of sight.
pub fn rests(app: &AppHandle) -> bool {
    times(app).rests(seconds(), SEEN.load(SeqCst), mac::zone())
}

/// The next check, when it is not simply a few minutes away.
pub fn later(app: &AppHandle) -> Option<Later> {
    times(app).later(last(), limit::until(), seconds(), mac::zone())
}

/// Looks at once whether a check is due, instead of at the next tick.
pub fn look() {
    *NUDGED.0.lock().unwrap_or_else(|e| e.into_inner()) = true;
    NUDGED.1.notify_all();
}

/// Its window came to the front.
pub fn came_back() {
    BACK.store(true, SeqCst);
    look();
}

/// The last check, also one from before Sift was started again.
fn last_ever(app: &AppHandle) -> Option<Last> {
    last().or_else(|| {
        let at = app.state::<Store>().get(SYNCED)?.parse().ok()?;
        Some(Last { at, failed: false })
    })
}

fn wait() {
    let nudged = NUDGED.0.lock().unwrap_or_else(|e| e.into_inner());
    let (mut nudged, _) = (NUDGED.1)
        .wait_timeout_while(nudged, TICK, |n| !*n)
        .unwrap_or_else(|e| e.into_inner());
    *nudged = false;
}

/// Tells you which of your own PRs need you. The log keeps the reason, never what was said.
pub fn alert(app: &AppHandle) {
    match config(app).and_then(|c| alerts::check(&app.state::<Store>(), &c)) {
        Ok(alerts) => {
            for a in alerts {
                let shown = notify::show(&a.pr, &a.title, &a.subtitle, &a.body);
                log(app, &format!("alert {} {}: {shown:?}", a.pr, a.title));
            }
        }
        Err(e) => log(app, &format!("alerts not checked: {e}")),
    }
}

pub const SYNCED: &str = "synced";

fn done(app: &AppHandle, problem: Option<String>) {
    let at = seconds();
    let failed = problem.is_some();
    *LAST.lock().unwrap_or_else(|e| e.into_inner()) = Some(Last { at, failed });
    update(app, |s| (s.problem, s.syncing) = (problem, false));
}

/// Whoever writes the queue holds this, so that nobody puts an older one back.
pub fn turn() -> MutexGuard<'static, ()> {
    static TURN: Mutex<()> = Mutex::new(());
    TURN.lock().unwrap_or_else(|e| e.into_inner())
}

/// Checks now, whatever the hour.
pub fn poll(app: &AppHandle) {
    // One at a time. A second one still runs, because it may follow something you just sent.
    let _turn = turn();
    let config = match config(app) {
        // Without a scope the search would cover all of GitHub.
        Ok(c) if c.scopes().is_empty() => return done(app, None),
        Ok(c) => c,
        Err(e) => return done(app, Some(e)),
    };
    app.state::<Shared>().lock().unwrap().syncing = true;
    let _ = app.emit("status", ());
    let started = Instant::now();
    limit::forget();
    let before = github::whole(&app.state::<Store>());
    let found = github::sync(&app.state::<Store>(), &config, seconds(), || {
        let _ = app.emit("changed", ());
    });
    log(
        app,
        &format!(
            "checked GitHub in {:.1}s: {:?}",
            started.elapsed().as_secs_f32(),
            found.as_ref().map(String::len)
        ),
    );
    let queue = found
        .as_ref()
        .ok()
        .and_then(|q| serde_json::from_str(q).ok());
    app.state::<Store>().keep_what_is_used();
    let reached = found.is_ok();
    if reached {
        let _ = app.state::<Store>().put(SYNCED, &seconds().to_string());
    }
    if limit::until() == 0 {
        limit::over();
    }
    done(app, found.err());
    if let Some(now) = &queue {
        let noted = changes::note(
            &app.state::<Store>(),
            &config,
            before.as_deref(),
            now,
            changes::ask,
        );
        if let Err(e) = noted {
            log(app, &format!("changes not all noted: {e}"));
        }
    }
    let quiet = quiet(app);
    if reached && !quiet {
        alert(app);
    }
    if reached {
        count_missing(app, &config);
    }
    // Asking took a while, and you may have changed your list meanwhile.
    if let (Some(queue), Ok(config)) = (queue, crate::app::config(app)) {
        let queue = allowed::only(&config, queue);
        let app = app.clone();
        thread::spawn(move || {
            after::follow(&app, &config, quiet);
            // Has the list of people ready, so the first search of the day is as quick as the others.
            find::people(&app.state::<Store>(), &config.owners_by_name());
            look_back(&app, &config);
            clash::follow(&app, &queue);
            if config.reading == Reading::All && !quiet && ai::may(&config, Job::Read).is_ok() {
                read_all(&app, &queue);
            }
        });
    }
}

/// What waits for you elsewhere, as a number. A list you changed meanwhile gets its own check, right after this one.
fn count_missing(app: &AppHandle, asked: &Config) {
    let missing = repos::missing(asked).unwrap_or_else(|e| {
        log(app, &format!("PRs elsewhere not counted: {e}"));
        None
    });
    if config(app).is_ok_and(|now| now.repos == asked.repos) {
        update(app, |s| s.missing = missing);
    }
}

/// Looks at a few PRs you approved long enough ago, whether a later one undid or fixed them.
fn look_back(app: &AppHandle, config: &Config) {
    match scars::round(
        &app.state::<Store>(),
        |pr| config.has(&pr.owner, &pr.repo),
        scars::now(),
        scars::ask,
    ) {
        Ok(0) => {}
        done => log(app, &format!("looked back at approvals: {done:?}")),
    }
}

/// Has Claude read whatever is new: first what names you, then your own PRs, then the rest.
fn read_all(app: &AppHandle, queue: &Value) {
    let (store, me) = (
        app.state::<Store>(),
        queue["me"].as_str().unwrap_or_default(),
    );
    let names_me = |pr: &Value| {
        let asked = pr["reviewRequests"]["nodes"].as_array();
        asked.is_some_and(|a| {
            a.iter()
                .any(|r| r["requestedReviewer"]["login"].as_str() == Some(me))
        })
    };
    let list = |k: &str| queue[k].as_array().cloned().unwrap_or_default();
    let (first, rest): (Vec<Value>, Vec<Value>) = list("asked").into_iter().partition(names_me);
    let prs: Vec<(Value, String, bool)> = (first.into_iter().map(|p| (p, false)))
        .chain(list("mine").into_iter().map(|p| (p, true)))
        .chain(list("agents").into_iter().map(|p| (p, false)))
        .chain(rest.into_iter().map(|p| (p, false)))
        .filter_map(|(pr, own)| github::files(&store, &pr).ok().map(|f| (pr, f, own)))
        .collect();
    let usd = Mutex::new(0.0);
    app.state::<Reader>().round(
        &store,
        &prs,
        // A round can last into an hour that is off.
        |pr| !quiet(app) && may_read(app, pr, Job::Read).is_ok(),
        |name, done| {
            log(app, &format!("AI read {name}: {done:?}"));
            *usd.lock().unwrap() += done.unwrap_or(0.0);
            let _ = app.emit("changed", ());
        },
    );
    let usd = usd.into_inner().unwrap();
    if usd > 0.0 {
        log(app, &format!("AI round done, US${usd:.2} at list price"));
    }
    let _ = app.emit("changed", ());
}

/// Checks for as long as Sift runs, when you chose. Goes by the clock, because a plain wait stands still while the
/// Mac sleeps. Call it on the main thread.
pub fn start(app: AppHandle) {
    let watched = app.get_webview_window("main").map(|w| {
        mac::watch(&w, |seen| {
            if !SEEN.swap(seen, SeqCst) && seen {
                BACK.store(true, SeqCst);
            }
            look();
        })
    });
    if let Some(Err(e)) = watched {
        SEEN.store(true, SeqCst);
        log(&app, &format!("not known when the window is in sight: {e}"));
    }
    thread::spawn(move || {
        let mut told = None;
        loop {
            let (now, seen) = (seconds(), SEEN.load(SeqCst));
            let (times, back) = (times(&app), BACK.swap(false, SeqCst));
            let next = times.next(last(), seen, limit::until(), now, mac::zone());
            // A check that is still under way is the one you would get.
            let back = back
                && !app.state::<Shared>().lock().unwrap().syncing
                && times.back(last_ever(&app), limit::until(), now);
            if back || next.is_some_and(|due| due <= now) {
                poll(&app);
            }
            hear::listen(&app);
            // An hour, a zone or a setting can change it without a check.
            let later = later(&app);
            if later != told {
                let _ = app.emit("status", ());
                told = later;
            }
            wait();
        }
    });
}
