//! What happens to your PR after its merge. Sift follows it until the checks on the branch it went into are done, says
//! when they broke, and can open a revert that you wrote. It never merges, and Claude is not asked.

use crate::{
    app::{config, log, ours, sent},
    config::Config,
    feature, notify,
    pr::PrRef,
    repos,
    store::Store,
};
use line::State;
use read::{found, look};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State as Kept};

mod line;
mod read;
mod undo;

feature![merged_prs, stop_following, revert];

const KEY: &str = "after";
/// One or two questions to GitHub for each at every check, so only so many are followed at once.
const AT_ONCE: usize = 10;
const MERGED: &str = "fragment F on PullRequest{repository{name owner{login} defaultBranchRef{name}} number title baseRefName mergedAt mergeCommit{oid}}";

/// A merged PR of yours.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Merged {
    pr: PrRef,
    title: String,
    /// The branch it went into.
    base: String,
    /// The commit it became there.
    commit: String,
    at: String,
    state: State,
    /// The alert was sent.
    #[serde(default)]
    told: bool,
    /// You do not want to hear more about it.
    #[serde(default)]
    dropped: bool,
    /// The number of the revert you opened.
    #[serde(default)]
    revert: Option<u64>,
}

/// The merged PRs that still matter: checks run, something broke, or it went well today.
#[tauri::command(async)]
fn merged_prs(app: AppHandle, store: Kept<'_, Store>) -> Result<Vec<Merged>, String> {
    let config = config(&app)?;
    let (hour, day) = (ago(&store, "-3 hours")?, ago(&store, "-1 day")?);
    let mut all = known(&store);
    all.retain(|m| config.has(&m.pr.owner, &m.pr.repo) && matters(m, &hour, &day));
    Ok(all)
}

#[tauri::command(async)]
fn stop_following(app: AppHandle, store: Kept<'_, Store>, pr: PrRef) -> Result<(), String> {
    ours(&app, &pr)?;
    change(&store, |all| {
        (all.iter_mut().filter(|m| m.pr == pr)).for_each(|m| m.dropped = true);
    })
}

/// Opens a PR that takes a merged one of yours out again, and gives its number. `commit` is the merge on screen.
#[tauri::command(async)]
fn revert(
    app: AppHandle,
    store: Kept<'_, Store>,
    pr: PrRef,
    commit: String,
    title: String,
    body: String,
) -> Result<u64, String> {
    ours(&app, &pr)?;
    if let Some(n) = (known(&store).iter().find(|m| m.pr == pr)).and_then(|m| m.revert) {
        return Err(format!("You already opened a revert, #{n}"));
    }
    let done = undo::open(&pr, &commit, &title, &body);
    let result = done.as_ref().map(|_| ()).map_err(String::clone);
    sent(&app, &format!("revert of {pr}"), result)?;
    let number = done?;
    // The PR is open by now, so a failure to remember it is no failure to send it.
    let kept = change(&store, |all| {
        (all.iter_mut().filter(|m| m.pr == pr)).for_each(|m| m.revert = Some(number));
    });
    if let Err(e) = kept {
        log(&app, &format!("revert of {pr} not remembered: {e}"));
    }
    Ok(number)
}

/// A time as GitHub writes it, so that both can be compared as text.
fn ago(store: &Store, by: &str) -> Result<String, String> {
    store
        .db()
        .query_row(
            "select strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?)",
            [by],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
}

fn matters(m: &Merged, hours_ago: &str, day_ago: &str) -> bool {
    !m.dropped
        && match m.state {
            State::Broke { .. } | State::Before { .. } => true,
            // Nothing seems to run on this branch.
            State::Waiting { running: false } => m.at.as_str() > hours_ago,
            State::Waiting { .. } | State::Green => m.at.as_str() > day_ago,
        }
}

fn known(store: &Store) -> Vec<Merged> {
    let kept = store.get(KEY);
    kept.and_then(|k| serde_json::from_str(&k).ok())
        .unwrap_or_default()
}

/// Never held while GitHub is asked, because what you press must not wait for that.
fn change(store: &Store, by: impl FnOnce(&mut Vec<Merged>)) -> Result<(), String> {
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(|e| e.into_inner());
    let mut all = known(store);
    by(&mut all);
    store.put(KEY, &json!(all).to_string())
}

/// Adds the new ones, and lets go of those from more than a week ago.
fn take_in(all: &mut Vec<Merged>, new: Vec<Merged>, week_ago: &str) {
    all.retain(|m| m.at.as_str() > week_ago);
    for m in new {
        if !all.iter().any(|k| k.pr == m.pr) {
            all.push(m);
        }
    }
    all.sort_by(|a, b| b.at.cmp(&a.at));
}

/// Something that broke is looked at until it is good again. The rest is over after two days.
fn is_due(m: &Merged, two_days_ago: &str) -> bool {
    !m.dropped
        && match m.state {
            State::Green => false,
            State::Broke { .. } | State::Before { .. } => true,
            State::Waiting { .. } => m.at.as_str() > two_days_ago,
        }
}

fn list(names: &[line::Check]) -> String {
    let named: Vec<&str> = names.iter().map(|c| &*c.name).take(3).collect();
    match names.len().saturating_sub(3) {
        _ if named == [""] => String::new(),
        0 => named.join(", "),
        more => format!("{} and {more} more", named.join(", ")),
    }
}

/// The alert for a merge that broke something, once.
fn alarm(m: &mut Merged) -> Option<(PrRef, String, String, String)> {
    let State::Broke { checks, sure, .. } = &m.state else {
        return None;
    };
    if std::mem::replace(&mut m.told, true) {
        return None;
    }
    let after = if *sure { "broke" } else { "may have broken" };
    let title = format!("#{} {after} {}", m.pr.number, m.base);
    let failed = list(checks);
    let body = if failed.is_empty() {
        String::new()
    } else {
        format!("Failed: {failed}")
    };
    Some((m.pr.clone(), title, m.title.clone(), body))
}

fn round(
    store: &Store,
    config: &Config,
    quiet: bool,
) -> Result<Vec<(PrRef, String, String, String)>, String> {
    let (two_days, week) = (ago(store, "-2 days")?, ago(store, "-7 days")?);
    let what = format!("is:pr is:merged author:@me merged:>={two_days} sort:updated-desc");
    let new = (repos::latest(config, &what, MERGED)?.1.iter())
        .filter_map(found)
        .collect();
    change(store, |all| take_in(all, new, &week))?;
    let mut due = known(store);
    due.retain(|m| config.has(&m.pr.owner, &m.pr.repo) && is_due(m, &two_days));
    let mut news = Vec::new();
    let mut problem = None;
    for m in due.iter().take(AT_ONCE) {
        match look(m) {
            Ok(state) => news.push((m.pr.clone(), state)),
            // The others still get their turn.
            Err(e) => problem = Some(format!("{}: {e}", m.pr)),
        }
    }
    let mut alarms = Vec::new();
    change(store, |all| {
        for (pr, state) in news {
            // You may have stopped following it meanwhile.
            if let Some(m) = all.iter_mut().find(|m| m.pr == pr && !m.dropped) {
                m.state = state;
                // One that is held back is told by the next round.
                if !quiet {
                    alarms.extend(alarm(m));
                }
            }
        }
    })?;
    match problem {
        Some(e) if alarms.is_empty() => Err(e),
        _ => Ok(alarms),
    }
}

/// Looks at your merged PRs, after each check with GitHub. While it is `quiet`, alerts wait.
pub fn follow(app: &AppHandle, config: &Config, quiet: bool) {
    static ONE: Mutex<()> = Mutex::new(());
    let Ok(_one) = ONE.try_lock() else { return };
    let store = app.state::<Store>();
    let before = store.get(KEY);
    match round(&store, config, quiet) {
        Ok(alarms) => {
            for (pr, title, subtitle, body) in alarms {
                let shown = notify::show(&pr, &title, &subtitle, &body);
                log(app, &format!("alert {pr} {title}: {shown:?}"));
            }
        }
        Err(e) => log(app, &format!("merged PRs not checked: {e}")),
    }
    if store.get(KEY) != before {
        let _ = app.emit("changed", ());
    }
}

#[cfg(test)]
mod tests;
