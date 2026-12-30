//! What the page Connections checks: whether all that Sift needs is there, and the few facts that a report of a problem can hold.
//! Nothing here reads `sift.log` or passes on an error: both can name a repository.

use crate::{ai, app::config, feature, github, store::Store};
use serde::Serialize;
use std::{ffi::CString, os::unix::ffi::OsStrExt, path::Path, process::Command, thread};
use tauri::{AppHandle, Manager, State};

mod crash;

/// Off for now. While it is false there is no page for reports, no crash is kept, and nothing is written.
const REPORTS: bool = false;

feature![check_sift, crashes, crashes_told, stands_at, page_crashed];

/// Called once, when Sift starts.
pub fn start(app: &AppHandle) {
    if REPORTS && let Ok(dir) = app.path().app_data_dir() {
        crash::watch(&dir, app.package_info().version.to_string());
    }
}

#[derive(Serialize)]
struct Version {
    id: ai::Id,
    version: Option<String>,
}

#[derive(Serialize)]
struct Found {
    macos: Option<String>,
    processor: &'static str,
    /// The versions of the programs. Nothing for one that was not found or did not answer.
    gh: Option<String>,
    git: Option<String>,
    /// Each AI service you connected, with its version.
    ai: Vec<Version>,
    /// Whether what Sift remembers can be read.
    remembers: bool,
    /// Free on the disk that holds it, in bytes.
    free: Option<u64>,
}

/// The first word that is a version, such as `2.50.1` in `git version 2.50.1 (Apple Git-155)`. The rest is not kept.
fn version_in(said: &str) -> Option<String> {
    let is = |w: &&str| {
        w.starts_with(|c: char| c.is_ascii_digit())
            && w.len() <= 20
            && w.chars().all(|c| c.is_ascii_digit() || c == '.')
    };
    said.split_whitespace().find(is).map(str::to_string)
}

fn version_of(program: impl AsRef<Path>, ask: &str) -> Option<String> {
    let out = Command::new(program.as_ref()).arg(ask).output().ok()?;
    (out.status.success())
        .then(|| version_in(&String::from_utf8_lossy(&out.stdout)))
        .flatten()
}

/// Without Apple's tools `git` only opens a window that offers to install them, so those are asked about first.
fn git() -> Option<String> {
    let tools = || {
        let out = Command::new("/usr/bin/xcode-select").arg("-p").output();
        out.is_ok_and(|o| o.status.success())
    };
    (!cfg!(target_os = "macos") || tools())
        .then(|| version_of("/usr/bin/git", "--version"))
        .flatten()
}

fn free(dir: &Path) -> Option<u64> {
    let dir = CString::new(dir.as_os_str().as_bytes()).ok()?;
    // SAFETY: `dir` ends in a zero, and `statvfs` fills `all` when it answers 0.
    let all = unsafe {
        let mut all = std::mem::zeroed::<libc::statvfs>();
        (libc::statvfs(dir.as_ptr(), &raw mut all) == 0).then_some(all)?
    };
    Some(u64::from(all.f_bavail) * all.f_frsize)
}

fn remembers(store: &Store) -> bool {
    let first = "select (select count(*) from (select 1 from doc limit 1)) + (select count(*) from (select 1 from draft limit 1))";
    (store.db())
        .query_row(first, [], |r| r.get::<_, i64>(0))
        .is_ok()
}

/// What Sift needs, looked at on this Mac. It asks nobody else and sends nothing.
#[tauri::command(async)]
fn check_sift(app: AppHandle, store: State<'_, Store>) -> Found {
    // Each starts another program, and an AI service alone can take a second.
    let gh = thread::spawn(|| version_of(github::program().ok()?, "--version"));
    let connected = config(&app).map(|c| ai::connected(&c)).unwrap_or_default();
    let ai = connected
        .into_iter()
        .map(|id| (id, thread::spawn(move || ai::services::version(id))));
    let ai: Vec<_> = ai.collect();
    Found {
        macos: version_of("/usr/bin/sw_vers", "-productVersion"),
        processor: std::env::consts::ARCH,
        git: git(),
        remembers: remembers(&store),
        free: (app.path().app_data_dir().ok()).and_then(|dir| free(&dir)),
        gh: gh.join().ok().flatten(),
        ai: (ai.into_iter())
            .map(|(id, version)| Version {
                id,
                version: version.join().ok().flatten().and_then(|v| version_in(&v)),
            })
            .collect(),
    }
}

/// The crashes that were kept, the newest first. Nothing at all while reports are off.
#[tauri::command(async)]
fn crashes() -> Option<Vec<crash::Crash>> {
    crash::kept().map(crash::Kept::all)
}

#[tauri::command(async)]
fn crashes_told() -> Result<(), String> {
    crash::kept().map_or(Ok(()), crash::Kept::told)
}

#[tauri::command(async)]
fn stands_at(place: String) {
    if let Some(kept) = crash::kept() {
        kept.stands_at(&place);
    }
}

/// An error in the page. Its text stays there: only the place in Sift's own code is passed on.
#[tauri::command(async)]
fn page_crashed(file: String, line: u32, column: u32, stopped: bool) {
    if let Some(kept) = crash::kept() {
        kept.add(&file, line, column, stopped);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn of_what_a_program_says_only_the_version_is_kept() {
        let some = |v: &str| Some(v.to_string());
        assert_eq!(
            version_in("git version 2.50.1 (Apple Git-155)"),
            some("2.50.1")
        );
        assert_eq!(
            version_in("gh version 2.108.0 (2026-11-01)\nhttps://github.com/cli/cli"),
            some("2.108.0")
        );
        assert_eq!(version_in("2.1.50 (Claude Code)"), some("2.1.50"));
        assert_eq!(version_in("26.1\n"), some("26.1"));
        assert_eq!(version_in("cannot open ~/code/acme/web"), None);
        assert_eq!(version_in("1.2-acme/web"), None);
    }

    #[test]
    fn looks_at_the_disk_and_at_what_sift_remembers() {
        assert!(free(&std::env::temp_dir()).is_some_and(|n| n > 0));
        assert_eq!(free(Path::new("/nothing/is/here")), None);
        let store = Store::memory();
        assert!(remembers(&store));
        store.db().execute_batch("drop table draft").unwrap();
        assert!(!remembers(&store));
    }

    #[test]
    fn a_program_that_is_not_there_has_no_version() {
        assert_eq!(version_of("/nothing/is/here", "--version"), None);
        assert!(git().is_some());
    }
}
