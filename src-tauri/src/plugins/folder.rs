//! The files of your plugins. Each is a source with types, and beside it the plain JavaScript that runs. Only the page of
//! plugins knows types: it checks the source, and here both are written together.

use crate::claude::hash;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

const MOST: usize = 64 << 10;
/// Types become spaces, so the JavaScript is seldom longer than its source.
const MOST_JS: usize = MOST * 2;
/// The last line of the JavaScript. It ends with a sign of both files, so a change to one of them shows.
const MADE: &str = "// Made by Sift from the .ts file beside it. Change that one in Sift. ";

/// Whether the source was checked as it is now.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Checked,
    /// Plain JavaScript from before Sift knew types. It runs as it always did.
    Unchecked,
    /// Another app changed it. What Sift made of it last still runs.
    Elsewhere,
}

#[derive(Debug, PartialEq)]
pub struct Found {
    pub name: String,
    /// What you write.
    pub source: String,
    /// What runs. Empty when Sift has not made it yet.
    pub code: String,
    pub state: State,
    /// Why its files cannot be used.
    pub problem: Option<String>,
}

/// The source and the JavaScript. The name is also that of the files, so nothing in it may lead to another folder.
fn files(dir: &Path, name: &str) -> Result<(PathBuf, PathBuf), String> {
    let fits = !name.is_empty()
        && name.trim() == name
        && name.chars().count() <= 40
        && (name.chars()).all(|c| c.is_alphanumeric() || " -_".contains(c));
    fits.then(|| {
        (
            dir.join(format!("{name}.ts")),
            dir.join(format!("{name}.js")),
        )
    })
    .ok_or_else(|| "A name has at most 40 letters, numbers, spaces and dashes".into())
}

/// The text of a file, or nothing when there is none.
fn read(file: &Path, most: usize) -> Result<Option<String>, String> {
    let size = match fs::metadata(file) {
        Ok(about) => about.len(),
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };
    if size > most as u64 {
        return Err("The file is over 64 KB".into());
    }
    fs::read_to_string(file)
        .map(Some)
        .map_err(|e| e.to_string())
}

/// The JavaScript without the line that Sift adds, and what that line says.
fn parts(js: &str) -> (&str, Option<&str>) {
    match js.rsplit_once('\n') {
        Some((code, last)) => match last.strip_prefix(MADE) {
            Some(sign) => (code, Some(sign)),
            None => (js, None),
        },
        None => (js, None),
    }
}

type Texts = (String, String, State);
fn texts(dir: &Path, name: &str) -> Result<Option<Texts>, String> {
    let (ts, js) = files(dir, name)?;
    let source = read(&ts, MOST)?;
    let js = read(&js, if source.is_some() { MOST_JS } else { MOST })?;
    let (code, sign) = js.as_deref().map(parts).unwrap_or_default();
    Ok(match source {
        Some(source) => {
            let same = sign.is_some_and(|s| s == hash(&[&source, code]));
            let state = if same {
                State::Checked
            } else {
                State::Elsewhere
            };
            Some((source, code.into(), state))
        }
        None if js.is_some() => Some((code.into(), code.into(), State::Unchecked)),
        None => None,
    })
}

pub fn all(dir: &Path) -> Result<Vec<Found>, String> {
    let mut names: Vec<String> = fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| Some(e.ok()?.path()))
        .filter(|p| p.is_file() && p.extension().is_some_and(|x| x == "js" || x == "ts"))
        .filter_map(|p| Some(p.file_stem()?.to_string_lossy().into_owned()))
        // Only tells an editor about types.
        .filter(|name| !name.ends_with(".d"))
        .collect();
    names.sort_by_key(|name| (name.to_lowercase(), name.clone()));
    names.dedup();
    let one = |name: String| {
        let (source, code, state, problem) = match texts(dir, &name) {
            Ok(Some((source, code, state))) => (source, code, state, None),
            // Gone since the folder was read.
            Ok(None) => return None,
            Err(why) => (String::new(), String::new(), State::Unchecked, Some(why)),
        };
        Some(Found {
            name,
            source,
            code,
            state,
            problem,
        })
    };
    Ok(names.into_iter().filter_map(one).collect())
}

/// A crash halfway must not leave half a file.
fn put(file: &Path, text: &str) -> Result<(), String> {
    let mut next = file.as_os_str().to_owned();
    next.push(".next");
    fs::write(&next, text).map_err(|e| e.to_string())?;
    fs::rename(&next, file).map_err(|e| e.to_string())
}

/// `was` is the source you started from, or nothing for a new plugin. So a file that another program made or changed
/// meanwhile is never written over.
pub fn save(
    dir: &Path,
    name: &str,
    source: &str,
    code: &str,
    was: Option<&str>,
) -> Result<(), String> {
    let (ts, js) = files(dir, name)?;
    let there = texts(dir, name)?;
    let made = format!("{code}\n{MADE}{}", hash(&[source, code]));
    if source.len() > MOST || made.len() > MOST_JS {
        return Err("A plugin can be at most 64 KB".into());
    }
    if let Some(was) = was {
        if there.is_none_or(|(source, ..)| source != was) {
            return Err(format!(
                "The file of “{name}” has changed since you opened it. Copy your code, then open the plugin again."
            ));
        }
        put(&ts, source)?;
        // Until this is done the two do not belong together, and the older one runs.
        return put(&js, &made);
    }
    if there.is_some() {
        return Err(taken(name));
    }
    create(&ts, name, source)?;
    put(&js, &made)
}

fn taken(name: &str) -> String {
    format!("There is already a plugin called “{name}”. Choose another name.")
}

/// A file that was not there before.
fn create(file: &Path, name: &str, text: &str) -> Result<(), String> {
    let mut new = fs::File::create_new(file).map_err(|e| match e.kind() {
        ErrorKind::AlreadyExists => taken(name),
        _ => e.to_string(),
    })?;
    new.write_all(text.as_bytes()).map_err(|e| e.to_string())
}

/// Writes what `all` found before it was removed, so that it finds the same again.
pub fn bring_back(
    dir: &Path,
    name: &str,
    source: &str,
    code: &str,
    state: State,
) -> Result<(), String> {
    if state == State::Checked {
        return save(dir, name, source, code, None);
    }
    let (ts, js) = files(dir, name)?;
    if source.len() > MOST || code.len() > MOST_JS {
        return Err("A plugin can be at most 64 KB".into());
    }
    if texts(dir, name)?.is_some() {
        return Err(taken(name));
    }
    if state == State::Unchecked {
        return create(&js, name, code);
    }
    create(&ts, name, source)?;
    // Without the last line of Sift it still says that another app changed it.
    if code.is_empty() {
        Ok(())
    } else {
        put(&js, code)
    }
}

pub fn remove(dir: &Path, name: &str) -> Result<(), String> {
    let (ts, js) = files(dir, name)?;
    let mut gone = false;
    // The JavaScript goes first, so that nothing is left that runs.
    for file in [js, ts] {
        match fs::remove_file(file) {
            Ok(()) => gone = true,
            Err(e) if e.kind() == ErrorKind::NotFound => {}
            Err(e) => return Err(e.to_string()),
        }
    }
    gone.then_some(())
        .ok_or_else(|| format!("“{name}” is already gone"))
}

#[cfg(test)]
#[path = "folder_tests.rs"]
mod tests;
