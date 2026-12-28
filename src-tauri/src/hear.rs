//! Hears sooner, from GitHub's own notifications: it asks whether there is news, and looks again at the PR that the news
//! is about. News from a repository you did not allow is dropped as it comes in. Nothing is ever marked as read.

use crate::{
    alerts::quote,
    app::{config, log, ours},
    config::Config,
    feature, github, notify,
    poll::{self, limit},
    pr::PrRef,
    since,
    store::Store,
};
use ask::{About, Heard, Listener, News};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::{
    LazyLock, Mutex,
    atomic::{AtomicBool, Ordering::SeqCst},
};
use tauri::{AppHandle, Emitter, Manager};

mod ask;
mod place;
mod why;

feature![can_hear];

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Hear {
    /// Off until you turn it on.
    pub on: bool,
    /// Which news alert you: somebody asked for your review, named you, or checks failed on your PR.
    pub asked: bool,
    pub mentioned: bool,
    pub failed: bool,
}

impl Default for Hear {
    fn default() -> Self {
        Self {
            on: false,
            asked: true,
            mentioned: true,
            failed: true,
        }
    }
}

impl Hear {
    /// The choice counts only while you hear sooner. Otherwise the alerts are as they always were.
    pub fn tells_failed(&self) -> bool {
        !self.on || self.failed
    }
}

static LISTENER: LazyLock<Mutex<Listener>> = LazyLock::new(Mutex::default);
static DEAF: AtomicBool = AtomicBool::new(false);

/// GitHub refused the last time, although you want to hear sooner.
pub fn deaf() -> bool {
    DEAF.load(SeqCst)
}

fn set_deaf(app: &AppHandle, now: bool) {
    if DEAF.swap(now, SeqCst) != now {
        let _ = app.emit("status", ());
    }
}

/// Whether this sign-in may read notifications. Only how many come back is read, not what they say.
#[tauri::command(async)]
fn can_hear() -> Result<(), String> {
    let said = github::with_head(&["api", "notifications?per_page=1", "--jq", "length"])?;
    let mut listener = LISTENER.lock().unwrap_or_else(|e| e.into_inner());
    listener.may_hear(&said, poll::seconds())
}

/// Asks GitHub for news when that is due. Called every few seconds, for as long as Sift runs.
pub fn listen(app: &AppHandle) {
    let Ok(config) = config(app) else { return };
    let mut listener = LISTENER.lock().unwrap_or_else(|e| e.into_inner());
    if !config.hear.on {
        listener.forget();
        return set_deaf(app, false);
    }
    let now = poll::seconds();
    listener.only(config.scopes());
    if !listener.is_due(now, limit::until(), poll::rests(app)) {
        return;
    }
    let args = listener.question();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let said = github::with_head(&args).unwrap_or_else(|e| github::Said {
        error: Some(e),
        ..github::Said::default()
    });
    if let Some(e) = &said.error {
        limit::note(&said.head, e);
    }
    let before = listener.answered();
    let heard = listener.take(&said, &config, now);
    // Looking at the PRs takes a while, and turning this on must not wait for it.
    drop(listener);
    match heard {
        Heard::Refused => {
            log(app, "GitHub does not let this sign-in read notifications");
            set_deaf(app, true);
        }
        Heard::Failed => {}
        Heard::Nothing => set_deaf(app, false),
        Heard::News(news) => {
            set_deaf(app, false);
            log(app, &format!("heard {} things from GitHub", news.len()));
            follow(app, &config, &news, before);
        }
    }
}

fn stored(store: &Store) -> Option<Value> {
    serde_json::from_str(&store.get("queue")?).ok()
}

/// Looks again at each PR there is news about, and alerts you when it says why.
fn follow(app: &AppHandle, config: &Config, news: &[News], before: u64) {
    let store = app.state::<Store>();
    // The first check of all has not come through yet, and it brings everything.
    let Some(queue) = stored(&store) else { return };
    let me = queue["me"].as_str().unwrap_or_default();
    let Ok(fresh) = why::fresh(&store, before) else {
        return;
    };
    let (mut changed, mut own) = (false, false);
    for (pr, reason) in place::wanted(&queue, news) {
        // The rest comes with the next check.
        if limit::until() > poll::seconds() || poll::rests(app) {
            break;
        }
        // You may have changed your list meanwhile.
        if ours(app, &pr).is_err() {
            continue;
        }
        match look(&store, &pr, reason) {
            Ok(Some(raw)) => {
                changed = true;
                if raw["author"]["login"] == me {
                    own = true;
                } else {
                    tell(app, config, &pr, &raw, reason, me, &fresh);
                }
            }
            Ok(None) => {}
            Err(e) => log(app, &format!("{pr} not looked at after news: {e}")),
        }
    }
    if changed {
        let _ = app.emit("changed", ());
    }
    if own {
        // What it has told before is remembered there, so the next check does not tell it twice.
        poll::alert(app);
    }
}

/// Asks for this one PR and puts it in the queue as it is now.
fn look(store: &Store, pr: &PrRef, reason: &str) -> Result<Option<Value>, String> {
    let mut raw = github::one(pr)?;
    if raw.is_null() {
        return Ok(None);
    }
    let files = github::files(store, &raw)?;
    let _turn = poll::turn();
    let heads = since::heads(store);
    since::keep_answers(store, &raw, &files, heads.get(&crate::claude::name(&raw)));
    if since::changed(store, &raw, &files) {
        raw["changedSince"] = true.into();
    }
    if let Some(mut queue) = stored(store)
        && place::put(&mut queue, &raw, reason)
    {
        store.put("queue", &queue.to_string())?;
    }
    Ok(Some(raw))
}

/// GitHub keeps the reason of the first news for all that follows on a PR, so each one is looked up before it is told.
fn tell(
    app: &AppHandle,
    config: &Config,
    pr: &PrRef,
    raw: &Value,
    reason: &str,
    me: &str,
    fresh: &str,
) {
    let found = match reason {
        "review_requested" if config.hear.asked => why::asked(raw, me).map(|a| {
            let who = raw["author"]["login"].as_str().unwrap_or("Someone");
            let whose = if a.team { "your team" } else { "you" };
            let body = format!("{who} asks {whose} for a review.");
            (a.at, "asked to review", body)
        }),
        "mention" | "team_mention" if config.hear.mentioned => {
            let team = (reason == "team_mention").then_some(&*pr.owner);
            match why::talk(pr) {
                Ok(talk) => why::named(&talk, me, team)
                    .map(|s| (s.at.to_string(), "you were mentioned", quote(&s))),
                Err(e) => return log(app, &format!("{pr} not read after news: {e}")),
            }
        }
        _ => None,
    };
    let Some((at, what, body)) = found else {
        return;
    };
    let mut listener = LISTENER.lock().unwrap_or_else(|e| e.into_inner());
    if at.as_str() < fresh || !listener.first_time(&format!("{what} {pr}"), &at) {
        return;
    }
    drop(listener);
    let title = format!("#{}: {what}", pr.number);
    let subtitle = raw["title"].as_str().unwrap_or_default();
    let shown = notify::show(pr, &title, subtitle, &body);
    log(app, &format!("alert {pr} {title}: {shown:?}"));
}
