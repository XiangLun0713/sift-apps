//! Your plugins: files in a folder on this Mac, and what one of them says about a PR.

mod engine;
mod kept;
mod shape;
mod wall;

use crate::{
    app::{config_file, log, ours},
    feature,
    store::Store,
};
use engine::myself;
pub use engine::ran_as_child;
use kept::{Asked, ROUND, Said};
use serde::Serialize;
use shape::{Adds, Place};
use std::{fs, io::Write, path::Path, path::PathBuf, process::Command};
use tauri::{AppHandle, State};

feature![
    plugins,
    save_plugin,
    remove_plugin,
    run_plugin,
    run_plugin_on_all,
    open_plugins
];

const MOST: u64 = 64 << 10;
/// To start from, one for each place and a few more, with the places it fills. They come with Sift and never run by themselves.
const EXAMPLES: [(&str, &str, &[Place]); 9] = [
    (
        "Missing tests",
        include_str!("../plugins/missing-tests.js"),
        &[Place::Panel],
    ),
    (
        "Clock watch",
        include_str!("../plugins/clock-watch.js"),
        &[Place::Panel],
    ),
    (
        "Where the lines are",
        include_str!("../plugins/where-the-lines-are.js"),
        &[Place::Panel],
    ),
    (
        "No tests in the list",
        include_str!("../plugins/no-tests.js"),
        &[Place::List],
    ),
    (
        "Left behind",
        include_str!("../plugins/left-behind.js"),
        &[Place::Code],
    ),
    (
        "Largest file",
        include_str!("../plugins/largest-file.js"),
        &[Place::Brief],
    ),
    (
        "Worth asking",
        include_str!("../plugins/worth-asking.js"),
        &[Place::Comments],
    ),
    (
        "What the checks run on",
        include_str!("../plugins/what-the-checks-run-on.js"),
        &[Place::Log],
    ),
    (
        "Tagging",
        include_str!("../plugins/tagging.js"),
        &[Place::List, Place::Panel],
    ),
];

#[derive(Debug, PartialEq, Serialize)]
struct Plugin {
    name: String,
    code: String,
    /// Where it adds something.
    fills: Vec<Place>,
    /// Why its file cannot be used.
    problem: Option<String>,
}

#[derive(Serialize)]
struct Plugins {
    yours: Vec<Plugin>,
    examples: Vec<Plugin>,
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = config_file(app)?.with_file_name("plugins");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// The name is also that of the file, so nothing in it may lead to another folder.
fn file(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let fits = !name.is_empty()
        && name.trim() == name
        && name.chars().count() <= 40
        && (name.chars()).all(|c| c.is_alphanumeric() || " -_".contains(c));
    fits.then(|| dir.join(format!("{name}.js")))
        .ok_or_else(|| "A name has at most 40 letters, numbers, spaces and dashes".into())
}

fn read(file: &Path) -> Result<String, String> {
    let size = fs::metadata(file).map_err(|e| e.to_string())?.len();
    if size > MOST {
        return Err("The file is over 64 KB".into());
    }
    fs::read_to_string(file).map_err(|e| e.to_string())
}

fn all(dir: &Path) -> Result<Vec<Plugin>, String> {
    let mut found: Vec<Plugin> = fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| Some(e.ok()?.path()))
        .filter(|p| p.is_file() && p.extension().is_some_and(|x| x == "js"))
        .filter_map(|p| {
            let name = p.file_stem()?.to_string_lossy().into_owned();
            let code = file(dir, &name).and_then(|_| read(&p));
            Some(Plugin {
                name,
                fills: vec![],
                problem: code.as_ref().err().cloned(),
                code: code.unwrap_or_default(),
            })
        })
        .collect();
    found.sort_by_key(|p| p.name.to_lowercase());
    Ok(found)
}

/// `was` is the code you started from, or nothing for a new plugin. So a file that another program made or changed
/// meanwhile is never written over.
fn save(dir: &Path, name: &str, code: &str, was: Option<&str>) -> Result<(), String> {
    let file = file(dir, name)?;
    if code.len() as u64 > MOST {
        return Err("A plugin can be at most 64 KB".into());
    }
    let Some(was) = was else {
        let mut new = fs::File::create_new(&file).map_err(|e| match e.kind() {
            std::io::ErrorKind::AlreadyExists => {
                format!("There is already a plugin called “{name}”. Choose another name.")
            }
            _ => e.to_string(),
        })?;
        return new.write_all(code.as_bytes()).map_err(|e| e.to_string());
    };
    if read(&file)? != was {
        return Err(format!(
            "The file of “{name}” has changed since you opened it. Copy your code, then open the plugin again."
        ));
    }
    // A crash halfway must not leave half a file.
    let next = file.with_extension("js.next");
    fs::write(&next, code).map_err(|e| e.to_string())?;
    fs::rename(&next, &file).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn plugins(app: AppHandle, store: State<'_, Store>) -> Result<Plugins, String> {
    let example = |(name, code, fills): (&str, &str, &[Place])| Plugin {
        name: name.into(),
        code: code.into(),
        fills: fills.into(),
        problem: None,
    };
    let mut yours = all(&folder(&app)?)?;
    for p in yours.iter_mut().filter(|p| p.problem.is_none()) {
        p.fills = kept::fills_of(&store, &p.code, myself);
    }
    Ok(Plugins {
        yours,
        examples: EXAMPLES.map(example).into(),
    })
}

#[tauri::command(async)]
fn save_plugin(
    app: AppHandle,
    name: String,
    code: String,
    was: Option<String>,
) -> Result<(), String> {
    save(&folder(&app)?, &name, &code, was.as_deref())
}

#[tauri::command(async)]
fn remove_plugin(app: AppHandle, name: String) -> Result<(), String> {
    fs::remove_file(file(&folder(&app)?, &name)?).map_err(|e| e.to_string())
}

/// Runs it now, unless it has already spoken about this PR as it is. `keep` is false for code you are still writing.
#[tauri::command(async)]
fn run_plugin(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Asked,
    code: String,
    keep: bool,
) -> Result<Adds, String> {
    ours(&app, &pr.pr)?;
    kept::one(&store, &code, &pr, keep, myself)
}

/// Runs one plugin on many PRs, one after another. Null stands for a PR whose turn did not come, so ask again for those.
#[tauri::command(async)]
fn run_plugin_on_all(
    app: AppHandle,
    store: State<'_, Store>,
    prs: Vec<Asked>,
    code: String,
) -> Result<Vec<Option<Said>>, String> {
    for asked in &prs {
        ours(&app, &asked.pr)?;
    }
    let may = |asked: &Asked| ours(&app, &asked.pr);
    Ok(kept::all(&store, &code, &prs, may, myself, ROUND))
}

#[tauri::command(async)]
fn open_plugins(app: AppHandle) -> Result<(), String> {
    log(&app, "opened the plugins folder");
    Command::new("/usr/bin/open")
        .arg(folder(&app)?)
        .status()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_of_files_is_a_list_of_plugins() {
        let dir = std::env::temp_dir().join(format!("sift-plugins-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("old.js")).unwrap();
        save(&dir, "Missing tests", "pr => []", None).unwrap();
        // A new one never replaces another, and a changed file is never written over.
        assert!(save(&dir, "Missing tests", "x", None).is_err());
        save(&dir, "Missing tests", "pr => [1]", Some("pr => []")).unwrap();
        assert!(save(&dir, "Missing tests", "x", Some("pr => []")).is_err());
        fs::write(dir.join("clock.js"), "pr => 1").unwrap();
        fs::write(dir.join("notes.txt"), "no").unwrap();
        fs::write(dir.join("big.js"), "x".repeat(MOST as usize + 1)).unwrap();
        fs::write(dir.join("a.b.js"), "x").unwrap();
        let found = all(&dir).unwrap();
        let seen: Vec<_> = (found.iter())
            .map(|p| (&*p.name, &*p.code, p.problem.is_some()))
            .collect();
        assert_eq!(
            seen,
            [
                ("a.b", "", true),
                ("big", "", true),
                ("clock", "pr => 1", false),
                ("Missing tests", "pr => [1]", false),
            ]
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_name_stays_inside_the_folder() {
        let dir = Path::new("/plugins");
        assert_eq!(
            file(dir, "Clock watch-2").unwrap(),
            dir.join("Clock watch-2.js")
        );
        for bad in ["", " a", "../a", "a/b", "a\\b", ".a", "a.b", "a\nb", "a\0"] {
            assert!(file(dir, bad).is_err(), "{bad:?}");
        }
        assert!(file(dir, &"a".repeat(41)).is_err());
    }
}
