//! New versions of Sift, from its releases on GitHub. Sift looks and loads by itself, and never starts again by itself.
//! Each download must carry the signature of the key in `tauri.conf.json`, so a changed file is refused.

use crate::{
    app::{config_file, log},
    feature, poll, terminal,
};
use choices::Choices;
use files::Place;
use semver::Version;
use serde::Serialize;
use std::{
    fs,
    path::PathBuf,
    process::Command,
    sync::{
        Mutex, MutexGuard,
        atomic::{AtomicBool, Ordering::SeqCst},
    },
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

mod choices;
mod files;
mod rules;

feature![
    updates,
    choose_updates,
    look_for_update,
    restart_to_update,
    back_a_version,
    came_up
];

/// The list of betas. There is none yet, so the choice is switched off. It must be a list of its own: the finished one
/// is read by everybody.
const BETA: Option<&str> = None;

/// How often to see whether a look is due. By the clock, because a Mac that sleeps does not count the time.
const TICK: Duration = Duration::from_secs(60);

#[derive(Default)]
pub struct Updates {
    now: Mutex<Now>,
    looking: AtomicBool,
    /// One update or one way back at a time.
    replacing: AtomicBool,
}

#[derive(Default)]
struct Now {
    loading: Option<Version>,
    /// How much of it is here, in percent. None when nobody says how large it is.
    far: Option<u64>,
    ready: Option<(Version, Update)>,
    problem: Option<String>,
    looked_at: Option<u64>,
    next: u64,
    failures: u32,
}

impl Updates {
    fn now(&self) -> MutexGuard<'_, Now> {
        self.now.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// True again while it stands, and false once it is dropped, also after an early way out.
struct Busy<'a>(&'a AtomicBool);
impl<'a> Busy<'a> {
    fn take(flag: &'a AtomicBool) -> Option<Self> {
        (!flag.swap(true, SeqCst)).then_some(Self(flag))
    }
}
impl Drop for Busy<'_> {
    fn drop(&mut self) {
        self.0.store(false, SeqCst);
    }
}

/// What the page shows. Versions are as people say them.
#[derive(Serialize)]
struct Shown {
    version: String,
    by_itself: bool,
    beta: bool,
    /// Whether there is a list of betas to choose.
    has_beta: bool,
    looking: bool,
    loading: Option<String>,
    far: Option<u64>,
    ready: Option<String>,
    /// The version you can go back to.
    before: Option<String>,
    /// The version you went back from.
    left: Option<String>,
    problem: Option<String>,
    looked_at: Option<u64>,
    /// The next look, when Sift looks by itself.
    next: Option<u64>,
    place: Place,
    folder: String,
}

fn seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

fn mine(app: &AppHandle) -> Version {
    app.package_info().version.clone()
}

fn choices_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(config_file(app)?.with_file_name("updates.json"))
}

fn chosen(app: &AppHandle) -> Choices {
    choices_file(app).map_or_else(|_| Choices::default(), |f| choices::load(&f))
}

fn kept_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("before"))
}

fn loaded_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("update/loaded.tar.gz"))
}

fn before(app: &AppHandle) -> Option<(Version, PathBuf)> {
    files::before(&kept_dir(app).ok()?, &mine(app))
}

fn bundle() -> Option<PathBuf> {
    files::bundle(&std::env::current_exe().ok()?)
}

fn tell(app: &AppHandle) {
    let _ = app.emit("updates", ());
}

#[tauri::command(async)]
fn updates(app: AppHandle) -> Shown {
    let c = chosen(&app);
    let bundle = bundle();
    let state = app.state::<Updates>();
    let looking = state.looking.load(SeqCst);
    let now = state.now();
    let said = |v: &Version| rules::name(v);
    let place = files::place(bundle.as_deref());
    let goes = c.by_itself && matches!(place, Place::Free | Place::Locked);
    Shown {
        version: said(&mine(&app)),
        by_itself: c.by_itself,
        beta: c.beta && BETA.is_some(),
        has_beta: BETA.is_some(),
        looking,
        loading: now.loading.as_ref().map(said),
        far: now.far,
        ready: now.ready.as_ref().map(|(v, _)| said(v)),
        before: before(&app).map(|(v, _)| said(&v)),
        left: c.left.as_ref().map(said),
        problem: now.problem.clone(),
        looked_at: now.looked_at,
        next: (goes && now.next > 0).then_some(now.next),
        place,
        folder: (bundle.as_deref().and_then(|b| b.parent()))
            .map_or_else(String::new, |f| f.display().to_string()),
    }
}

#[tauri::command(async)]
fn choose_updates(app: AppHandle, by_itself: bool, beta: bool) -> Result<(), String> {
    let beta = beta && BETA.is_some();
    let was = choices::change(&choices_file(&app)?, |c| {
        let was = c.clone();
        (c.by_itself, c.beta) = (by_itself, beta);
        was
    })?;
    log(
        &app,
        &format!("updates: by itself {by_itself}, beta {beta}"),
    );
    let state = app.state::<Updates>();
    let mut now = state.now();
    if was.beta != beta || (by_itself && !was.by_itself) {
        now.next = 0;
    }
    if !beta && now.ready.as_ref().is_some_and(|(v, _)| !v.pre.is_empty()) {
        now.ready = None;
    }
    drop(now);
    tell(&app);
    Ok(())
}

/// The newest version on the lists you chose. A list that fails counts only when no other gave one.
async fn find(app: &AppHandle, asked: bool) -> Result<Option<Update>, String> {
    let wish = chosen(app).wish(asked);
    let mut lists = vec![None];
    if let (true, Some(beta)) = (wish.beta, BETA) {
        lists.push(Some(beta));
    }
    let (mut best, mut failed) = (None::<(Version, Update)>, None);
    for list in lists {
        let wish = wish.clone();
        let mut from = app
            .updater_builder()
            .version_comparator(move |mine, found| rules::wanted(&mine, &found.version, &wish));
        if let Some(list) = list {
            let at = list
                .parse()
                .map_err(|_| "The list of betas has no address")?;
            from = from.endpoints(vec![at]).map_err(|e| e.to_string())?;
        }
        let found = match from.build() {
            Ok(updater) => updater.check().await,
            Err(e) => Err(e),
        };
        match found {
            Ok(Some(update)) => {
                let version = Version::parse(update.version.trim_start_matches('v'))
                    .map_err(|e| e.to_string())?;
                if best.as_ref().is_none_or(|(b, _)| version > *b) {
                    best = Some((version, update));
                }
            }
            Ok(None) => {}
            Err(e) => failed = Some(e.to_string()),
        }
    }
    match (best, failed) {
        (Some((_, update)), _) => Ok(Some(update)),
        (None, Some(why)) => Err(why),
        (None, None) => Ok(None),
    }
}

/// Finds a newer version and loads it, whole and with the right signature.
async fn load(app: &AppHandle, asked: bool) -> Result<Option<(Version, Update)>, String> {
    let Some(update) = find(app, asked).await? else {
        return Ok(None);
    };
    let version =
        Version::parse(update.version.trim_start_matches('v')).map_err(|e| e.to_string())?;
    app.state::<Updates>().now().loading = Some(version.clone());
    tell(app);
    let from = update.clone();
    files::whole(
        &loaded_file(app)?,
        |bytes| update.verify(bytes).map_err(|e| e.to_string()),
        || async move {
            let mut here = 0;
            let more = |bytes: usize, size: Option<u64>| {
                here += bytes as u64;
                let far = rules::far(here, size);
                let new = std::mem::replace(&mut app.state::<Updates>().now().far, far) != far;
                if new {
                    tell(app);
                }
            };
            from.download(more, || {}).await.map_err(|e| e.to_string())
        },
    )
    .await?;
    Ok(Some((version, update)))
}

async fn look(app: &AppHandle, asked: bool) {
    let state = app.state::<Updates>();
    let place = files::place(bundle().as_deref());
    // There it could never be put in place. The page says so.
    if matches!(place, Place::Sealed | Place::Loose) || state.replacing.load(SeqCst) {
        return;
    }
    let Some(busy) = Busy::take(&state.looking) else {
        return;
    };
    tell(app);
    let found = load(app, asked).await;
    {
        let mut now = state.now();
        (now.loading, now.far) = (None, None);
        match found {
            Ok(found) => {
                (now.failures, now.problem, now.looked_at) = (0, None, Some(seconds()));
                // You may have turned betas off while one was loading.
                let beta = chosen(app).beta;
                now.ready = found.filter(|(v, _)| beta || v.pre.is_empty());
                if let Some((v, _)) = &now.ready {
                    log(app, &format!("update: {v} is ready"));
                }
            }
            // What was ready before still is, unless its file is gone, and a restart looks at that.
            Err(e) => {
                log(app, &format!("update: {e}"));
                (now.failures, now.problem) = (now.failures + 1, Some(e));
            }
        }
        now.next = seconds() + rules::wait(now.failures);
    }
    drop(busy);
    tell(app);
}

/// Now, because you asked.
#[tauri::command]
async fn look_for_update(app: AppHandle) {
    look(&app, true).await;
}

/// Looks by itself, once a day and never in quiet hours.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        loop {
            let due = app.state::<Updates>().now().next <= seconds();
            if due && chosen(&app).by_itself && !poll::quiet(&app) {
                tauri::async_runtime::block_on(look(&app, false));
            }
            thread::sleep(TICK);
        }
    });
}

/// Ends what runs in the terminal, which a restart alone would leave.
fn again(app: &AppHandle) -> ! {
    terminal::end_all(app);
    app.restart()
}

/// Only after a click. Keeps the version you have, puts the new one in its place and starts it.
#[tauri::command]
async fn restart_to_update(app: AppHandle) -> Result<(), String> {
    let done = tauri::async_runtime::spawn_blocking({
        let app = app.clone();
        move || replace(&app)
    });
    done.await.map_err(|e| e.to_string())??;
    again(&app)
}

fn replace(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<Updates>();
    let _busy = Busy::take(&state.replacing).ok_or("Sift is being replaced already")?;
    let ready = state.now().ready.clone();
    let (version, update) = ready.ok_or("There is no new version to start")?;
    let file = loaded_file(app)?;
    let bytes = fs::read(&file).map_err(|e| e.to_string());
    let bytes = bytes.and_then(|b| match update.verify(&b) {
        Ok(()) => Ok(b),
        Err(e) => Err(e.to_string()),
    });
    let bytes = bytes.map_err(|e| {
        let mut now = state.now();
        (now.ready, now.next) = (None, 0);
        drop(now);
        tell(app);
        format!("The new version is not whole any more, so Sift loads it again. {e}")
    })?;
    let bundle = bundle().ok_or("This copy of Sift is not an app")?;
    files::keep(&bundle, &kept_dir(app)?, &mine(app)).map_err(|e| {
        format!("Nothing was changed, because the version you have could not be kept. {e}")
    })?;
    let put = update.install(&bytes).map_err(|e| e.to_string());
    log(app, &format!("update to {version}: {put:?}"));
    put.map_err(|e| {
        let folder = bundle.parent().unwrap_or(&bundle).display();
        format!("The new version could not be put in {folder}. {e}")
    })?;
    let _ = fs::remove_file(file);
    Ok(())
}

fn go_back(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<Updates>();
    let _busy = Busy::take(&state.replacing).ok_or("Sift is being replaced already")?;
    let (version, file) = before(app).ok_or("The version before is not on this Mac any more")?;
    let bundle = bundle().ok_or("This copy of Sift is not an app")?;
    if files::place(Some(&bundle)) != Place::Free {
        let folder = bundle.parent().unwrap_or(&bundle).display();
        return Err(format!(
            "Sift may not change {folder}. Ask whoever looks after this Mac"
        ));
    }
    let done = files::put_back(&file, &bundle, &version);
    log(app, &format!("back to {version}: {done:?}"));
    done?;
    let left = mine(app);
    if let Err(e) = choices::change(&choices_file(app)?, |c| c.left = Some(left)) {
        log(app, &format!("update: {e}"));
    }
    Ok(())
}

/// Your drafts and settings stay: each version only adds to the database (`store/older.rs`).
#[tauri::command]
async fn back_a_version(app: AppHandle) -> Result<(), String> {
    let done = tauri::async_runtime::spawn_blocking({
        let app = app.clone();
        move || go_back(&app)
    });
    done.await.map_err(|e| e.to_string())??;
    again(&app)
}

/// The first start of another version, for the interface to say once.
#[derive(Serialize)]
struct Came {
    version: String,
    newer: bool,
}

/// The window is there with all it needs, so this start did not fail.
#[tauri::command(async)]
fn came_up(app: AppHandle) -> Result<Option<Came>, String> {
    let mine = mine(&app);
    let was = choices::change(&choices_file(&app)?, |c| c.came_up(&mine))?;
    if let Ok(dir) = kept_dir(&app) {
        files::tidy(&dir, &mine);
    }
    Ok(was.map(|was| Came {
        version: rules::name(&mine),
        newer: mine > was,
    }))
}

/// Call it before anything else that can fail. After two starts that did not come up it offers the version before, in a
/// window of macOS, because Sift's own may be what does not work.
pub fn begin(app: &AppHandle) {
    let mine = mine(app);
    let failed = choices_file(app).and_then(|f| choices::change(&f, |c| c.starts(&mine)));
    let (Ok(true), Some((version, _))) = (failed, before(app)) else {
        return;
    };
    let (mine, version) = (rules::name(&mine), rules::name(&version));
    log(
        app,
        "update: the last starts failed, so the way back is offered",
    );
    let back = format!("Go back to {version}");
    let text = format!(
        "Sift {mine} did not start the last times. You can go back to {version}. Your drafts and settings stay."
    );
    if ask(&text, &["Try again", &back]).as_deref() != Some(&back) {
        return;
    }
    match go_back(app) {
        Ok(()) => again(app),
        Err(e) => drop(ask(&format!("Sift could not go back. {e}"), &["Go on"])),
    }
}

/// Which button was pressed. None after a minute, so a start at login never waits for good.
fn ask(text: &str, buttons: &[&str]) -> Option<String> {
    // The words come in as arguments, so nothing in them is ever run.
    const SCRIPT: &str = "on run argv
set given to display dialog (item 1 of argv) buttons (rest of argv) default button ((count of argv) - 1) with title \"Sift\" giving up after 60
return button returned of given
end run";
    let done = Command::new("/usr/bin/osascript")
        .args(["-e", SCRIPT, text])
        .args(buttons)
        .output()
        .ok()?;
    let pressed = String::from_utf8(done.stdout).ok()?;
    Some(pressed.trim().to_string()).filter(|p| !p.is_empty())
}
