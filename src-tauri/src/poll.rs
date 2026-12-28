//! The check with GitHub every few minutes, and what follows from it: alerts, and Claude reading what is new.

use crate::{
    after, alerts, allowed,
    app::{Shared, config, log, may_read, update},
    clash,
    claude::Reader,
    config::{Config, Reading},
    find, github, notify, repos, scars,
    store::Store,
};
use serde_json::Value;
use std::{
    sync::Mutex,
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager};

const POLL: Duration = Duration::from_secs(5 * 60);
/// After a check that failed, such as when the network is not back yet.
const RETRY: Duration = Duration::from_secs(30);
const TICK: Duration = Duration::from_secs(10);

/// Goes by the clock, because a plain wait stands still while the Mac sleeps.
fn is_due(last: SystemTime, now: SystemTime, failed: bool) -> bool {
    let wait = if failed { RETRY } else { POLL };
    // A clock that was set back counts as due.
    now.duration_since(last).map_or(true, |gone| gone >= wait)
}

/// Tells you which of your own PRs need you. The log keeps the reason, never what was said.
fn alert(app: &AppHandle) {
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

pub fn poll(app: &AppHandle) {
    // One at a time. A second one still runs, because it may follow something you just sent.
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(|e| e.into_inner());
    let config = match config(app) {
        // Without a scope the search would cover all of GitHub.
        Ok(c) if c.scopes().is_empty() => return update(app, |s| s.problem = None),
        Ok(c) => c,
        Err(e) => return update(app, |s| s.problem = Some(e)),
    };
    app.state::<Shared>().lock().unwrap().syncing = true;
    let _ = app.emit("status", ());
    let started = Instant::now();
    let done = github::sync(&app.state::<Store>(), &config);
    log(
        app,
        &format!(
            "checked GitHub in {:.1}s: {:?}",
            started.elapsed().as_secs_f32(),
            done.as_ref().map(String::len)
        ),
    );
    let queue = done
        .as_ref()
        .ok()
        .and_then(|q| serde_json::from_str(q).ok());
    app.state::<Store>().keep_what_is_used();
    let reached = done.is_ok();
    if let (true, Ok(now)) = (reached, SystemTime::now().duration_since(UNIX_EPOCH)) {
        let _ = app.state::<Store>().put(SYNCED, &now.as_secs().to_string());
    }
    update(app, |s| (s.problem, s.syncing) = (done.err(), false));
    if reached {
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
            after::follow(&app, &config);
            // Has the list of people ready, so the first search of the day is as quick as the others.
            find::people(&app.state::<Store>(), &config.owners_by_name());
            look_back(&app, &config);
            clash::follow(&app, &queue);
            if config.reading == Reading::All {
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
        |pr| may_read(app, pr).is_ok(),
        |name, done| {
            log(app, &format!("Claude read {name}: {done:?}"));
            *usd.lock().unwrap() += done.unwrap_or(0.0);
            let _ = app.emit("changed", ());
        },
    );
    let usd = usd.into_inner().unwrap();
    if usd > 0.0 {
        log(
            app,
            &format!("Claude round done, US${usd:.2} at list price"),
        );
    }
    let _ = app.emit("changed", ());
}

/// Checks now, and then for as long as Sift runs.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        loop {
            poll(&app);
            let last = SystemTime::now();
            let failed = app.state::<Shared>().lock().unwrap().problem.is_some();
            while !is_due(last, SystemTime::now(), failed) {
                thread::sleep(TICK);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_again_after_sleep_and_soon_after_a_failure() {
        let at = |s| UNIX_EPOCH + Duration::from_secs(s);
        assert!(!is_due(at(1000), at(1299), false));
        assert!(is_due(at(1000), at(1300), false));
        assert!(is_due(at(1000), at(9000), false));
        assert!(!is_due(at(1000), at(1029), true));
        assert!(is_due(at(1000), at(1030), true));
        assert!(is_due(at(1000), at(900), false));
    }
}
