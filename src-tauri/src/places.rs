//! Where your own copies of the repositories are on this Mac. They can stand in several folders, some levels down, and
//! you can say which one counts for a repository. What is found is only looked at, never changed.

use crate::{
    app::{config, home},
    config::Config,
    feature,
    handoff::git,
    pr::PrRef,
    repos,
    store::Store,
};
use serde::Serialize;
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    path::{Path, PathBuf},
};
use tauri::AppHandle;

feature![copies];

/// `~/code/globex/apps/web` is three below `~/code`.
const DEEP: usize = 3;
/// A folder with more in it than this is not one for projects.
const MOST: usize = 4_000;
/// macOS asks before an app may look into these, so you have to name them yourself.
const ASKS: [&str; 8] = [
    "Library",
    "Desktop",
    "Documents",
    "Downloads",
    "Movies",
    "Music",
    "Pictures",
    "Applications",
];
pub const NONE: &str = "Say where your projects are first";

/// Your own copy of a repository, with the owner and the name that it says it has.
#[derive(Clone, Debug, PartialEq)]
pub struct Copy {
    pub dir: PathBuf,
    pub owner: String,
    pub name: String,
}

#[derive(Clone, Debug, Default)]
pub struct Places {
    home: PathBuf,
    folders: Vec<PathBuf>,
    /// `owner/name` in small letters, and the copy you chose for it.
    chosen: BTreeMap<String, PathBuf>,
}

/// `owner/repo` from any form of a GitHub address.
fn slug(url: &str) -> Option<(String, String)> {
    let path = url.trim().trim_end_matches('/').trim_end_matches(".git");
    let path = path
        .strip_prefix("git@github.com:")
        .or(path.strip_prefix("https://github.com/"))
        .or(path.strip_prefix("ssh://git@github.com/"))?;
    let (owner, repo) = path.split_once('/')?;
    (!repo.contains('/')).then(|| (owner.into(), repo.into()))
}

/// The address of `origin`, as git writes it. Starting git for each of a hundred copies would take a second.
fn origin(settings: &str) -> Option<&str> {
    let mut inside = false;
    let mut last = None;
    for line in settings.lines().map(str::trim) {
        if line.starts_with('[') {
            inside = line == r#"[remote "origin"]"#;
        } else if inside && let Some((key, url)) = line.split_once('=') {
            last = (key.trim().eq_ignore_ascii_case("url"))
                .then(|| url.trim().trim_matches('"'))
                .or(last);
        }
    }
    last
}

fn copy_at(dir: &Path) -> Option<Copy> {
    let at = dir.join(".git");
    let known = fs::read_to_string(at.join("config")).ok();
    let url = match known.as_deref().and_then(origin) {
        Some(url) => url.to_string(),
        // In a worktree this is a file. An address can also stand in a file that the settings include.
        None if at.exists() => git(dir, &["config", "remote.origin.url"]).ok()?,
        None => return None,
    };
    let (owner, name) = slug(&url)?;
    Some(Copy {
        dir: dir.into(),
        owner,
        name,
    })
}

/// A copy can still carry the name the repository had before it was renamed.
fn now_called(store: &Store, owner: &str, repo: &str) -> Option<String> {
    let key = format!("renamed:{owner}/{repo}");
    if let Some(known) = store.get(&key) {
        return Some(known);
    }
    let name = repos::repo_name(owner, repo).ok()?;
    let _ = store.put(&key, &name);
    Some(name)
}

fn key(owner: &str, name: &str) -> String {
    format!("{owner}/{name}").to_lowercase()
}

impl Places {
    pub fn of(config: &Config, home: &Path) -> Self {
        let full = |folder: &str| match folder.strip_prefix("~/") {
            Some(rest) => home.join(rest),
            None if folder == "~" => home.into(),
            None => folder.into(),
        };
        let all = std::iter::once(&config.code).chain(&config.folders);
        Self {
            home: home.into(),
            folders: all.filter(|f| !f.is_empty()).map(|f| full(f)).collect(),
            chosen: (config.copies.iter())
                .map(|(repo, dir)| (repo.to_lowercase(), full(dir)))
                .collect(),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.folders.is_empty() && self.chosen.is_empty()
    }

    /// Every copy in one of your folders. A worktree has no place of its own here: only the main copy counts.
    fn within(&self, folder: &Path) -> Result<Vec<Copy>, String> {
        let mut found = Vec::new();
        let mut now = vec![folder.to_path_buf()];
        let mut seen = 0;
        fs::read_dir(folder).map_err(|e| format!("{}: {e}", folder.display()))?;
        for level in 0..=DEEP {
            let mut next = Vec::new();
            for dir in now {
                if dir.join(".git").exists() {
                    // What stands inside a copy belongs to it.
                    found.extend(copy_at(&dir).filter(|_| dir.join(".git").is_dir()));
                    continue;
                }
                if level == DEEP {
                    continue;
                }
                for entry in fs::read_dir(&dir).into_iter().flatten().flatten() {
                    let name = entry.file_name();
                    let name = name.to_string_lossy();
                    let skip = name.starts_with('.')
                        || name == "node_modules"
                        || (dir == self.home && ASKS.contains(&&*name));
                    let kind = entry.file_type();
                    let path = entry.path();
                    // A link could lead round in a circle, so it counts only right in your folder.
                    let is = kind.is_ok_and(|k| k.is_dir())
                        || (level == 0 && path.join(".git").is_dir());
                    if !skip && is && seen < MOST {
                        seen += 1;
                        next.push(path);
                    }
                }
            }
            next.sort();
            now = next;
        }
        Ok(found)
    }

    /// Every copy in all your folders, each once. A folder that is not there, such as one on a disk you took out, takes
    /// nothing from the others.
    pub fn all(&self) -> Vec<Copy> {
        let mut seen = HashSet::new();
        (self.folders.iter())
            .flat_map(|f| self.within(f).unwrap_or_default())
            .filter(|c| seen.insert(c.dir.canonicalize().unwrap_or_else(|_| c.dir.clone())))
            .collect()
    }

    fn is_of(store: &Store, copy: &Copy, pr: &PrRef) -> bool {
        copy.owner.eq_ignore_ascii_case(&pr.owner)
            && (copy.name.eq_ignore_ascii_case(&pr.repo)
                || now_called(store, &pr.owner, &copy.name)
                    .is_some_and(|n| n.eq_ignore_ascii_case(&pr.repo)))
    }

    /// The copies of the repository of a PR. The one you chose stands alone, and has to be one of it.
    fn of_pr(&self, store: &Store, pr: &PrRef) -> Result<Vec<Copy>, String> {
        if let Some(dir) = self.chosen.get(&key(&pr.owner, &pr.repo)) {
            let copy = copy_at(dir).filter(|c| Self::is_of(store, c, pr));
            return (copy.map(|c| vec![c]))
                .ok_or_else(|| format!("{} is not a copy of {}", dir.display(), pr.repo));
        }
        let all = self.all();
        let by_name = |c: &&Copy| key(&c.owner, &c.name) == key(&pr.owner, &pr.repo);
        let same: Vec<Copy> = all.iter().filter(by_name).cloned().collect();
        if !same.is_empty() {
            return Ok(same);
        }
        Ok(all
            .into_iter()
            .filter(|c| Self::is_of(store, c, pr))
            .collect())
    }

    /// Your own copy of the repository of a PR, to work in. With several, only you know which.
    pub fn checkout(&self, store: &Store, pr: &PrRef) -> Result<PathBuf, String> {
        if self.is_empty() {
            return Err(NONE.into());
        }
        let mut all = self.of_pr(store, pr)?;
        match all.len() {
            0 => Err(format!(
                "Sift found no copy of {} where your projects are",
                pr.repo
            )),
            1 => Ok(all.remove(0).dir),
            n => Err(format!("You have {n} copies of {}. Choose one", pr.repo)),
        }
    }

    /// Any copy will do to read what was committed.
    pub fn any(&self, store: &Store, pr: &PrRef) -> Option<PathBuf> {
        let mut all = self.of_pr(store, pr).ok()?;
        (!all.is_empty()).then(|| all.remove(0).dir)
    }
}

pub fn places(app: &AppHandle) -> Result<Places, String> {
    Ok(Places::of(&config(app)?, &home(app)?))
}

/// With `~` for your own folder, as people write it.
pub fn short(folder: &Path, home: Option<&Path>) -> String {
    match home.and_then(|h| folder.strip_prefix(h).ok()) {
        Some(rest) if rest.as_os_str().is_empty() => "~".into(),
        Some(rest) => format!("~/{}", rest.display()),
        None => folder.display().to_string(),
    }
}

#[derive(Debug, PartialEq, Serialize)]
struct Looked {
    /// How many of your repositories each folder holds, in their order. Nothing for one that cannot be read.
    folders: Vec<Option<usize>>,
    /// Where each repository you allow was found, by `owner/name` in small letters.
    repos: BTreeMap<String, Vec<String>>,
    /// Those whose chosen folder is not a copy of them.
    wrong: Vec<String>,
}

fn look(places: &Places, store: &Store, has: impl Fn(&str, &str) -> bool) -> Looked {
    let mut repos: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for c in places.all().iter().filter(|c| has(&c.owner, &c.name)) {
        let at = short(&c.dir, Some(&places.home));
        repos.entry(key(&c.owner, &c.name)).or_default().push(at);
    }
    let of = |repo: &str| {
        let (owner, name) = repo.split_once('/').unwrap_or_default();
        PrRef {
            owner: owner.into(),
            repo: name.into(),
            number: 0,
        }
    };
    let chosen = (places.chosen.keys()).filter(|r| has(&of(r).owner, &of(r).repo));
    Looked {
        folders: (places.folders.iter())
            .map(|f| {
                let found = places.within(f).ok()?;
                Some((found.iter().filter(|c| has(&c.owner, &c.name))).count())
            })
            .collect(),
        repos,
        wrong: chosen
            .filter(|r| places.of_pr(store, &of(r)).is_err())
            .cloned()
            .collect(),
    }
}

/// Where your copies are, for the settings. Copies of a repository you did not allow are not named.
#[tauri::command(async)]
fn copies(app: AppHandle, store: tauri::State<'_, Store>) -> Result<Looked, String> {
    let config = config(&app)?;
    Ok(look(&places(&app)?, &store, |owner, name| {
        config.has(owner, name)
    }))
}

#[cfg(test)]
mod tests;
