mod alerts;
mod checks;
mod claude;
mod code;
mod config;
mod draft;
mod edit;
mod find;
mod github;
mod handoff;
#[cfg(test)]
mod live;
mod notify;
mod own;
mod pr;
mod read;
mod setup;
mod store;
mod threads;
mod tone;
mod update;
mod write;

use claude::Reader;
use config::{Config, Reading};
use pr::PrRef;
use serde::Serialize;
use serde_json::{Value, json};
use std::{
    fs::OpenOptions,
    io::Write,
    sync::Mutex,
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use store::Store;
use tauri::{
    AppHandle, Emitter, Manager, State,
    menu::{Menu, MenuBuilder, MenuItem, MenuItemBuilder, PredefinedMenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_deep_link::DeepLinkExt;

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

#[derive(Clone, Default, Serialize)]
struct Shell {
    problem: Option<String>,
    opened: Option<PrRef>,
    /// Goes up each time, so the same PR can be opened twice in a row.
    opens: u64,
    syncing: bool,
}
type Shared = Mutex<Shell>;

#[derive(Serialize)]
struct Status {
    #[serde(flatten)]
    shell: Shell,
    /// When GitHub last answered, in seconds.
    synced_at: Option<u64>,
    version: String,
    alerts: &'static str,
    reading: usize,
    at_login: bool,
}

/// One line per event in ~/Library/Logs/dev.sift.desktop/sift.log.
fn log(app: &AppHandle, line: &str) {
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

fn update(app: &AppHandle, change: impl FnOnce(&mut Shell)) {
    change(&mut app.state::<Shared>().lock().unwrap());
    let _ = app.emit("changed", ());
}

fn reveal(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn open_pr(app: &AppHandle, pr: PrRef, from: &'static str) {
    log(app, &format!("opened {pr} from {from}"));
    update(app, |s| (s.opened, s.opens) = (Some(pr), s.opens + 1));
    reveal(app);
}

fn config_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("config.json"))
}

fn config(app: &AppHandle) -> Result<Config, String> {
    Config::load(&config_file(app)?)
}

/// Any page can open a `sift://` link, so only PRs of your owners are followed.
fn follow_link(app: &AppHandle, pr: PrRef) {
    match config(app) {
        Ok(c) if c.has(&pr.owner) => open_pr(app, pr, "link"),
        _ => {
            log(app, "ignored a link from outside your organisations");
            let _ = app.emit("refused", pr.owner);
            reveal(app);
        }
    }
}

/// The first line of the menu, which says the count in words.
struct CountLine(MenuItem<tauri::Wry>);

/// The interface works out the groups, so it says how many need you.
#[tauri::command(async)]
fn set_waiting(app: AppHandle, line: State<'_, CountLine>, count: u64) {
    let _ = line.0.set_text(match count {
        0 => "Nothing needs your review".into(),
        1 => "1 PR needs your review".into(),
        n => format!("{n} PRs need your review"),
    });
    if let Some(tray) = app.tray_by_id("main") {
        let shown = tray.set_title((count > 0).then(|| count.to_string()));
        log(&app, &format!("menu bar: {count}, {shown:?}"));
    }
}

/// Tells you which of your own PRs need you. The log keeps the reason, never what was said.
fn alert(app: &AppHandle) {
    match config(app).and_then(|c| alerts::check(&app.state::<Store>(), &c.scope())) {
        Ok(alerts) => {
            for a in alerts {
                let shown = notify::show(&a.pr, &a.title, &a.subtitle, &a.body);
                log(app, &format!("alert {} {}: {shown:?}", a.pr, a.title));
            }
        }
        Err(e) => log(app, &format!("alerts not checked: {e}")),
    }
}

const SYNCED: &str = "synced";

fn poll(app: &AppHandle) {
    // One at a time. A second one still runs, because it may follow something you just sent.
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(|e| e.into_inner());
    let config = match config(app) {
        // Without owners the search would cover all of GitHub.
        Ok(c) if c.owners.is_empty() => return,
        Ok(c) => c,
        Err(e) => return update(app, |s| s.problem = Some(e)),
    };
    app.state::<Shared>().lock().unwrap().syncing = true;
    let _ = app.emit("status", ());
    let started = Instant::now();
    let done = github::sync(&app.state::<Store>(), &config.scope());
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
    let reached = done.is_ok();
    if let (true, Ok(now)) = (reached, SystemTime::now().duration_since(UNIX_EPOCH)) {
        let _ = app.state::<Store>().put(SYNCED, &now.as_secs().to_string());
    }
    update(app, |s| (s.problem, s.syncing) = (done.err(), false));
    if reached {
        alert(app);
    }
    if let Some(queue) = queue {
        let app = app.clone();
        thread::spawn(move || {
            // Has the list of people ready, so the first search of the day is as quick as the others.
            find::people(&app.state::<Store>(), &config.owners);
            if config.reading == Reading::All {
                read_all(&app, &queue);
            }
        });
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
        .chain(rest.into_iter().map(|p| (p, false)))
        .filter_map(|(pr, own)| github::files(&store, &pr).ok().map(|f| (pr, f, own)))
        .collect();
    let usd = Mutex::new(0.0);
    app.state::<Reader>().round(&store, &prs, |name, done| {
        log(app, &format!("Claude read {name}: {done:?}"));
        *usd.lock().unwrap() += done.unwrap_or(0.0);
        let _ = app.emit("changed", ());
    });
    let usd = usd.into_inner().unwrap();
    if usd > 0.0 {
        log(
            app,
            &format!("Claude round done, US${usd:.2} at list price"),
        );
    }
    let _ = app.emit("changed", ());
}

/// The last queue GitHub gave, so the window is never empty while a check runs.
#[tauri::command(async)]
fn queue(store: State<'_, Store>) -> Value {
    let queue = store
        .get("queue")
        .and_then(|q| serde_json::from_str::<Value>(&q).ok());
    let (mut briefs, mut checks) = (serde_json::Map::new(), serde_json::Map::new());
    let prs = |k: &str| {
        queue
            .as_ref()
            .and_then(|q| q[k].as_array().cloned())
            .unwrap_or_default()
    };
    let known = |key: String| store.get(&key).and_then(|v| serde_json::from_str(&v).ok());
    for pr in prs("asked").iter().chain(&prs("mine")) {
        let Some(files) = github::known_files(&store, pr) else {
            continue;
        };
        if let Some(b) = known(claude::key(pr, &files)) {
            briefs.insert(claude::name(pr), b);
        }
        if let Some(c) = known(claude::check_key(pr, &files)) {
            checks.insert(claude::name(pr), c);
        }
    }
    json!({ "queue": queue, "briefs": briefs, "checks": checks })
}

/// For a PR you opened before its turn in the background came. `own` is whether you wrote it.
#[tauri::command(async)]
fn brief(app: AppHandle, store: State<'_, Store>, pr: Value, own: bool) -> Result<Value, String> {
    may_read(&app, &pr)?;
    let files = github::files(&store, &pr)?;
    let (brief, asked) = claude::read(&store, &pr, &files, own)?;
    if asked {
        log(
            &app,
            &format!("Claude read {} on opening", claude::name(&pr)),
        );
    }
    Ok(brief)
}

/// The interface asks for this when a PR would otherwise enter the fast lane.
#[tauri::command(async)]
fn second_read(app: AppHandle, store: State<'_, Store>, pr: Value) -> Result<Value, String> {
    may_read(&app, &pr)?;
    let files = github::files(&store, &pr)?;
    let done = claude::second_read(&store, &app.state::<Reader>(), &pr, &files);
    if !matches!(done, Ok((_, false))) {
        let usd = done.as_ref().map(|(c, _)| c["usd"].as_f64());
        log(
            &app,
            &format!("second read of {}: {usd:?}", claude::name(&pr)),
        );
    }
    done.map(|(check, _)| check)
}

/// `how` is `never`, `once` or `again`.
#[tauri::command(async)]
fn left(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Value,
    how: String,
) -> Result<Option<Value>, String> {
    may_read(&app, &pr)?;
    let how = match &*how {
        "again" => claude::Ask::Again,
        "once" => claude::Ask::Once,
        _ => claude::Ask::Never,
    };
    let files = github::files(&store, &pr)?;
    let asked = std::cell::Cell::new(false);
    let talk = || {
        asked.set(true);
        github::talk(&pr)
    };
    let done = claude::left(&store, &pr, &files, talk, how);
    if asked.get() {
        let usd = done.as_ref().map(|d| d.as_ref().map(|d| d["usd"].as_f64()));
        log(
            &app,
            &format!("what is left on {}: {usd:?}", claude::name(&pr)),
        );
    }
    done
}

#[tauri::command(async)]
fn commits(app: AppHandle, pr: PrRef) -> Result<Vec<read::Commit>, String> {
    ours(&app, &pr)?;
    read::commits(&pr)
}

#[tauri::command(async)]
fn commit_files(app: AppHandle, pr: PrRef, oid: String) -> Result<Vec<Value>, String> {
    ours(&app, &pr)?;
    read::commit_files(&pr, &oid)
}

#[tauri::command(async)]
fn viewed(app: AppHandle, pr: PrRef) -> Result<read::Viewed, String> {
    ours(&app, &pr)?;
    read::viewed(&pr)
}

#[tauri::command(async)]
fn set_viewed(app: AppHandle, pr: PrRef, id: String, path: String, on: bool) -> Result<(), String> {
    ours(&app, &pr)?;
    read::set_viewed(&id, &path, on)
}

#[tauri::command(async)]
fn stack_brief(app: AppHandle, store: State<'_, Store>, text: String) -> Result<Value, String> {
    if config(&app)?.reading == Reading::Off {
        return Err("Claude is off in Settings".into());
    }
    claude::read_stack(&store, &text)
}

#[tauri::command(async)]
fn files(store: State<'_, Store>, pr: Value) -> Result<String, String> {
    github::files(&store, &pr)
}

#[tauri::command(async)]
fn files_at(store: State<'_, Store>, pr: Value, oid: String) -> Result<String, String> {
    github::files_at(&store, &pr, &oid)
}

/// Outside the project, because it quotes real reviews.
fn tone_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    let file = dir.join("tone.md");
    if !file.exists() {
        std::fs::write(&file, tone::START).map_err(|e| e.to_string())?;
    }
    Ok(file)
}

/// Runs one step of drafting with everything it needs, and tells the interface how far it is.
fn at_desk<T>(
    app: &AppHandle,
    pr: &Value,
    work: impl FnOnce(&draft::Desk, &str, &dyn Fn(&str)) -> Result<T, String>,
) -> Result<T, String> {
    may_read(app, pr)?;
    let store = app.state::<Store>();
    let files = github::files(&store, pr)?;
    let tone = std::fs::read_to_string(tone_file(app)?).map_err(|e| e.to_string())?;
    let root = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("code");
    let desk = draft::Desk {
        store: &store,
        trees: &app.state::<code::Trees>(),
        root: &root,
        tone: &tone,
    };
    let name = claude::name(pr);
    let tell = |step: &str| {
        let _ = app.emit("drafting", json!({ "name": name, "step": step }));
    };
    let started = Instant::now();
    let done = work(&desk, &files, &tell);
    let how = done.as_ref().map(|_| "done").map_err(String::clone);
    log(
        app,
        &format!(
            "draft of {name} in {}s: {how:?}",
            started.elapsed().as_secs()
        ),
    );
    done
}

#[tauri::command(async)]
fn draft_review(app: AppHandle, pr: Value) -> Result<Value, String> {
    at_desk(&app, &pr, |desk, files, tell| {
        draft::draft(desk, &pr, files, tell).map(|(d, _)| d)
    })
}

#[tauri::command(async)]
fn recheck(app: AppHandle, pr: Value, comments: Vec<draft::Comment>) -> Result<Value, String> {
    at_desk(&app, &pr, |desk, files, tell| {
        draft::again(desk, &pr, files, &comments, tell)
    })
}

/// Adds what you changed in a draft to the end of the tone file.
#[tauri::command(async)]
fn learn(app: AppHandle, lessons: Vec<String>) -> Result<(), String> {
    let mut file = OpenOptions::new()
        .append(true)
        .open(tone_file(&app)?)
        .map_err(|e| e.to_string())?;
    for l in lessons {
        let line: String = l
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(700)
            .collect();
        writeln!(file, "- {line}").map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command(async)]
fn open_tone(app: AppHandle) -> Result<(), String> {
    let file = tone_file(&app)?;
    let opened = std::process::Command::new("/usr/bin/open")
        .arg("-t")
        .arg(file)
        .status();
    opened.map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn file_text(pr: Value, path: String) -> Result<String, String> {
    github::file_text(&pr, &path)
}

fn ours(app: &AppHandle, pr: &PrRef) -> Result<(), String> {
    (config(app)?.has(&pr.owner))
        .then_some(())
        .ok_or_else(|| "This PR is outside the organisations you chose".into())
}

/// Nothing goes to Claude for other owners, or when you turned Claude off.
fn may_read(app: &AppHandle, pr: &Value) -> Result<(), String> {
    let c = config(app)?;
    if c.reading == Reading::Off {
        return Err("Claude is off in Settings".into());
    }
    let owner = pr["repository"]["owner"]["login"].as_str();
    (c.has(owner.unwrap_or_default()))
        .then_some(())
        .ok_or_else(|| "This PR is outside the organisations you chose".into())
}

#[tauri::command(async)]
fn one(app: AppHandle, pr: PrRef) -> Result<Value, String> {
    ours(&app, &pr)?;
    github::one(&pr)
}

#[tauri::command(async)]
fn find_prs(
    app: AppHandle,
    store: State<'_, Store>,
    text: String,
) -> Result<Vec<find::Found>, String> {
    find::find(&store, &config(&app)?, &text)
}

#[tauri::command(async)]
fn description(app: AppHandle, store: State<'_, Store>, pr: PrRef) -> Result<String, String> {
    ours(&app, &pr)?;
    github::description(&store, &pr)
}

#[tauri::command(async)]
fn known_description(store: State<'_, Store>, pr: PrRef) -> Option<String> {
    github::known_description(&store, &pr)
}

#[tauri::command(async)]
fn settings(app: AppHandle) -> Result<Config, String> {
    config(&app)
}

#[tauri::command(async)]
fn save_settings(app: AppHandle, next: Config) -> Result<(), String> {
    let before = config(&app).unwrap_or_default();
    next.save(&config_file(&app)?)?;
    config::speak_as(&next);
    log(&app, "settings saved");
    let _ = app.emit("changed", ());
    if before.owners != next.owners || before.reading != next.reading {
        thread::spawn(move || poll(&app));
    }
    Ok(())
}

#[tauri::command(async)]
fn setup_state() -> setup::State {
    setup::look()
}

#[tauri::command(async)]
fn learn_from_past(app: AppHandle) -> Result<usize, String> {
    let c = config(&app)?;
    let done = tone::learn(&tone_file(&app)?, &c.scope());
    log(&app, &format!("learnt from past comments: {done:?}"));
    done
}

/// Logs what was sent, never the text itself.
fn sent(app: &AppHandle, what: &str, done: Result<(), String>) -> Result<(), String> {
    log(app, &format!("{what}: {done:?}"));
    done
}

#[tauri::command(async)]
fn review(app: AppHandle, pr: PrRef, review: write::Review) -> Result<(), String> {
    ours(&app, &pr)?;
    sent(
        &app,
        &format!("review on {pr}"),
        write::review(&pr, &review),
    )
}

#[tauri::command(async)]
fn reply(app: AppHandle, pr: PrRef, thread: String, body: String) -> Result<(), String> {
    ours(&app, &pr)?;
    sent(
        &app,
        &format!("reply on {pr}"),
        write::reply(&thread, &body),
    )
}

#[tauri::command(async)]
fn resolve(app: AppHandle, pr: PrRef, thread: String) -> Result<(), String> {
    ours(&app, &pr)?;
    sent(&app, &format!("resolve on {pr}"), write::resolve(&thread))
}

#[tauri::command(async)]
fn edit_now(app: AppHandle, pr: PrRef) -> Result<edit::Now, String> {
    ours(&app, &pr)?;
    edit::look(&pr)
}

#[tauri::command(async)]
fn edit_find(app: AppHandle, pr: PrRef, text: String) -> Result<edit::Found, String> {
    ours(&app, &pr)?;
    edit::find(&pr, &text)
}

#[tauri::command(async)]
fn edit_save(
    app: AppHandle,
    pr: PrRef,
    edit: edit::Edit,
    images: Vec<github::Image>,
) -> Result<String, String> {
    ours(&app, &pr)?;
    let done = edit::save(&pr, &edit, &images);
    sent(
        &app,
        &format!("edit of {pr}"),
        done.as_ref().map(|_| ()).map_err(String::clone),
    )?;
    done
}

#[tauri::command(async)]
fn talk(app: AppHandle, pr: PrRef) -> Result<threads::Talk, String> {
    ours(&app, &pr)?;
    threads::talk(&pr)
}

#[tauri::command(async)]
fn say(
    app: AppHandle,
    pr: PrRef,
    text: String,
    images: Vec<github::Image>,
) -> Result<String, String> {
    ours(&app, &pr)?;
    let done = threads::say(&pr, &text, &images);
    sent(
        &app,
        &format!("comment on {pr} with {} pictures", images.len()),
        done.as_ref().map(|_| ()).map_err(String::clone),
    )?;
    done
}

#[tauri::command(async)]
fn people(app: AppHandle, store: State<'_, Store>) -> Result<Vec<find::Person>, String> {
    Ok(find::people(&store, &config(&app)?.owners))
}

#[tauri::command(async)]
fn react(
    app: AppHandle,
    pr: PrRef,
    comment: String,
    content: String,
    on: bool,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = threads::react(&comment, &content, on);
    sent(&app, &format!("reaction on {pr}"), done)
}

#[tauri::command(async)]
fn apply_suggestion(
    app: AppHandle,
    pr: PrRef,
    comment: String,
    commit: String,
    text: String,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = threads::apply(&pr, &comment, &commit, &text);
    sent(&app, &format!("suggested change on {pr}"), done)
}

#[tauri::command(async)]
fn checks(app: AppHandle, pr: PrRef) -> Result<checks::Checks, String> {
    ours(&app, &pr)?;
    checks::look(&pr)
}

#[tauri::command(async)]
fn check_log(app: AppHandle, pr: PrRef, job: u64) -> Result<Value, String> {
    ours(&app, &pr)?;
    checks::log(&pr, job)
}

#[tauri::command(async)]
fn rerun(app: AppHandle, pr: PrRef) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = checks::rerun(&pr);
    sent(&app, &format!("re-run of failed checks on {pr}"), done)
}

#[tauri::command(async)]
fn behind(app: AppHandle, pr: PrRef, branch: String) -> Result<own::Behind, String> {
    ours(&app, &pr)?;
    own::behind(&pr, &branch)
}

#[tauri::command(async)]
fn update_branch(app: AppHandle, pr: PrRef, branch: String, commit: String) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = own::update(&pr, &branch, &commit);
    sent(&app, &format!("branch update of {pr}"), done)
}

/// Looks at how a PR can merge. Changes nothing.
#[tauri::command(async)]
fn merge_plan(app: AppHandle, pr: PrRef) -> Result<own::Plan, String> {
    ours(&app, &pr)?;
    own::look(&pr)
}

#[tauri::command(async)]
fn merge(
    app: AppHandle,
    pr: PrRef,
    way: String,
    method: String,
    commit: String,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = own::merge(&pr, &way, &method, &commit);
    sent(&app, &format!("merge ({way}) of {pr}"), done)
}

#[tauri::command(async)]
fn set_draft(app: AppHandle, pr: PrRef, draft: bool) -> Result<(), String> {
    ours(&app, &pr)?;
    let what = if draft { "back to draft" } else { "mark ready" };
    sent(&app, &format!("{what} of {pr}"), own::set_draft(&pr, draft))
}

#[tauri::command(async)]
fn set_open(app: AppHandle, pr: PrRef, open: bool) -> Result<(), String> {
    ours(&app, &pr)?;
    let what = if open { "reopen" } else { "close" };
    sent(&app, &format!("{what} {pr}"), own::set_open(&pr, open))
}

#[tauri::command(async)]
fn hand_off(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
    branch: String,
    blockers: Vec<String>,
) -> Result<String, String> {
    ours(&app, &pr)?;
    let folder = config(&app)?.code;
    if folder.is_empty() {
        return Err("Choose the folder with your checkouts in Settings first".into());
    }
    let folder = match folder.strip_prefix("~/") {
        Some(rest) => app.path().home_dir().map_err(|e| e.to_string())?.join(rest),
        None => folder.into(),
    };
    let done = handoff::open(&store, &folder, &pr, &branch, &blockers);
    log(&app, &format!("hand-off of {pr}: {done:?}"));
    done
}

#[tauri::command(async)]
fn check_now(app: AppHandle) {
    poll(&app);
}

#[tauri::command(async)]
fn browse(url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https links open".into());
    }
    std::process::Command::new("/usr/bin/open")
        .arg(url)
        .status()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn status(app: AppHandle, shell: State<'_, Shared>, store: State<'_, Store>) -> Status {
    let shell = shell.lock().unwrap().clone();
    Status {
        shell,
        synced_at: store.get(SYNCED).and_then(|s| s.parse().ok()),
        version: app.package_info().version.to_string(),
        alerts: notify::permission(),
        reading: app
            .state::<Reader>()
            .left
            .load(std::sync::atomic::Ordering::SeqCst),
        at_login: app.autolaunch().is_enabled().unwrap_or(false),
    }
}

#[tauri::command(async)]
fn test_alert() -> Result<(), String> {
    test_alert_now()
}

fn test_alert_now() -> Result<(), String> {
    let pr = PrRef {
        owner: "example".into(),
        repo: "demo".into(),
        number: 1,
    };
    notify::show(&pr, "Test alert", "", "Click me and Sift opens this PR.")
}

#[tauri::command(async)]
fn set_at_login(app: AppHandle, on: bool) -> Result<(), String> {
    let login = app.autolaunch();
    log(&app, &format!("start at login: {on}"));
    if on { login.enable() } else { login.disable() }.map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--at-login"]),
        ))
        .manage(Shared::default())
        .manage(Reader::default())
        .manage(code::Trees::default())
        .invoke_handler(tauri::generate_handler![
            status,
            test_alert,
            set_at_login,
            set_waiting,
            queue,
            files,
            files_at,
            file_text,
            brief,
            left,
            commits,
            commit_files,
            viewed,
            set_viewed,
            stack_brief,
            second_read,
            one,
            find_prs,
            description,
            known_description,
            check_now,
            browse,
            review,
            reply,
            resolve,
            edit_now,
            edit_find,
            edit_save,
            talk,
            say,
            people,
            react,
            apply_suggestion,
            checks,
            check_log,
            rerun,
            behind,
            update_branch,
            merge_plan,
            merge,
            set_draft,
            set_open,
            hand_off,
            draft_review,
            recheck,
            learn,
            open_tone,
            settings,
            save_settings,
            setup_state,
            setup::sign_in,
            setup::stop_sign_in,
            learn_from_past,
            update::newer_version,
            update::install_update
        ])
        .on_window_event(|window, event| {
            // Closing the window keeps the menu bar count running.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let store = Store::open(&dir.join("sift.db"))?;
            store.forget_older_than(30);
            app.manage(store);
            if let Ok(c) = config(app.handle()) {
                config::speak_as(&c);
            }
            let line = MenuItemBuilder::new("Checking review requests")
                .enabled(false)
                .build(app)?;
            app.manage(CountLine(line.clone()));
            let menu = MenuBuilder::new(app)
                .item(&line)
                .separator()
                .item(&MenuItemBuilder::with_id("open", "Open Sift").build(app)?)
                .item(&MenuItemBuilder::with_id("check", "Check now").build(app)?)
                .separator()
                .quit()
                .build()?;
            TrayIconBuilder::with_id("main")
                .icon_templated(tauri::include_image!("icons/tray.png"))
                .menu(&menu)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => reveal(app),
                    "check" => {
                        let app = app.clone();
                        thread::spawn(move || poll(&app));
                    }
                    _ => {}
                })
                .build(app)?;

            // The usual menu of a Mac app, with Settings where people look for it.
            let menu = Menu::default(app.handle())?;
            if let Some(first) = menu.items()?.first().and_then(|m| m.as_submenu()) {
                let settings = MenuItemBuilder::with_id("settings", "Settings…")
                    .accelerator("Cmd+,")
                    .build(app)?;
                first.insert(&settings, 2)?;
                first.insert(&PredefinedMenuItem::separator(app)?, 3)?;
            }
            app.set_menu(menu)?;
            app.on_menu_event(|app, event| {
                if event.id().as_ref() == "settings" {
                    reveal(app);
                    let _ = app.emit("settings", ());
                }
            });

            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                if let Some(pr) = event.urls().iter().find_map(|u| PrRef::parse(u.as_str())) {
                    follow_link(&handle, pr);
                }
            });
            let handle = app.handle().clone();
            notify::setup(move |pr, later| match later {
                Some(done) => log(&handle, &format!("remind later of {pr}: {done:?}")),
                None => open_pr(&handle, pr, "alert"),
            });
            let handle = app.handle().clone();
            thread::spawn(move || {
                loop {
                    poll(&handle);
                    let last = SystemTime::now();
                    let failed = handle.state::<Shared>().lock().unwrap().problem.is_some();
                    while !is_due(last, SystemTime::now(), failed) {
                        thread::sleep(TICK);
                    }
                }
            });
            let has = |arg: &str| std::env::args().any(|a| a == arg);
            log(
                app.handle(),
                if has("--at-login") {
                    "started at login"
                } else {
                    "started"
                },
            );
            if !has("--at-login") {
                reveal(app.handle());
            }
            let test = has("--test-alert");
            let handle = app.handle().clone();
            thread::spawn(move || {
                // Leaves time to answer the permission question on the first start.
                thread::sleep(Duration::from_secs(if test { 8 } else { 1 }));
                log(&handle, &format!("alerts: {}", notify::permission()));
                if test {
                    log(&handle, &format!("test alert: {:?}", test_alert_now()));
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Sift could not start")
        .run(|app, event| {
            if let tauri::RunEvent::Reopen { .. } = event {
                reveal(app);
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
