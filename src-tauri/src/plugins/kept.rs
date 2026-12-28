//! What plugins said, kept with the other documents. So a plugin runs again only when its code or the PR changed.

use super::{
    engine::{Answer, Runner, VERSION, is_final},
    shape::{Adds, Place},
};
use crate::{claude::hash, github, pr::PrRef, store::Store};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::{
    collections::BTreeSet,
    process::Command,
    sync::Mutex,
    time::{Duration, Instant},
};

/// For all PRs together. The rest of them can have a round of their own.
pub const ROUND: Duration = Duration::from_secs(20);
const NO_CODE: &str = "Sift does not have the code of this PR yet. Open it again in a moment.";
const NOT_THE_SAME: &str =
    "It named other places in fills than it did before. They have to be the same every time.";

/// A PR as the window shows it. Its code is not in here, because Sift has that and it can be large.
#[derive(Clone, Deserialize)]
pub struct Asked {
    #[serde(flatten)]
    pub pr: PrRef,
    commit: String,
    title: String,
    by: String,
    risk: Option<String>,
}

#[derive(Deserialize)]
struct Changed {
    path: String,
    patch: Option<String>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
pub enum Said {
    Adds { adds: Adds },
    Problem { problem: String },
}

impl From<Answer> for Said {
    fn from(said: Answer) -> Self {
        match said {
            Ok(adds) => Self::Adds { adds },
            Err(problem) => Self::Problem { problem },
        }
    }
}

/// The added lines of a patch, the number that each has in the new file, and the removed lines.
fn lines_of(patch: &str) -> (Vec<&str>, Vec<u64>, Vec<&str>) {
    let start = |l: &str| -> Option<u64> {
        let (_, new) = l.strip_prefix("@@ -")?.split_once(" +")?;
        new.split([',', ' ']).next()?.parse().ok()
    };
    let (mut added, mut at, mut removed) = (vec![], vec![], vec![]);
    let mut next = 0;
    for l in patch.split('\n') {
        if let Some(from) = start(l) {
            next = from;
        } else if let Some(line) = l.strip_prefix('+') {
            added.push(line);
            at.push(next);
            next += 1;
        } else if let Some(line) = l.strip_prefix('-') {
            removed.push(line);
        } else if !l.starts_with('\\') {
            next += 1;
        }
    }
    (added, at, removed)
}

impl Asked {
    /// What a plugin gets, without the files. It holds no address, no token and no way back into Sift.
    fn head(&self) -> Value {
        let PrRef {
            owner,
            repo,
            number,
        } = &self.pr;
        json!({ "id": number, "repo": format!("{owner}/{repo}"), "title": self.title, "by": self.by, "risk": self.risk })
    }

    /// All that a plugin gets, or nothing when Sift does not have the code.
    fn seen(&self, store: &Store) -> Option<Value> {
        let text = store.get(&github::files_key_of(&self.pr, &self.commit))?;
        let files: Vec<Changed> = serde_json::from_str(&text).ok()?;
        let files = files.iter().map(|f| {
            let (added, at, removed) = lines_of(f.patch.as_deref().unwrap_or_default());
            json!({ "path": f.path, "added": added, "addedAt": at, "removed": removed })
        });
        let mut all = self.head();
        all["files"] = files.collect();
        Some(all)
    }

    /// Where its answer is kept: under the code of the plugin and all that it is given.
    fn key(&self, store: &Store, code: &str) -> Option<String> {
        let PrRef {
            owner,
            repo,
            number,
        } = &self.pr;
        let raw = json!({ "repository": { "name": repo, "owner": { "login": owner } }, "number": number,
            "headRefOid": self.commit });
        let lines = github::known_code(store, &raw)?;
        let given = hash(&[code, &self.head().to_string(), &lines]);
        Some(format!("plugin:{VERSION}:{given}"))
    }
}

type Kept<T> = Result<T, String>;
fn known<T: DeserializeOwned>(store: &Store, key: &str) -> Option<Kept<T>> {
    serde_json::from_str(&store.get(key)?).ok()
}

fn keep<T: Serialize>(store: &Store, key: &str, said: &Kept<T>) {
    if let (true, Ok(text)) = (is_final(said), serde_json::to_string(said)) {
        // Without it the plugin only runs once more.
        let _ = store.put(key, &text);
    }
}

/// The places a plugin fills. It is asked once for each version of its code.
fn fills<P: Fn() -> Result<Command, String>>(
    store: &Store,
    code: &str,
    keeps: bool,
    plugin: &mut Runner<P>,
) -> Kept<Vec<Place>> {
    let key = format!("plugin:{VERSION}:fills:{}", hash(&[code]));
    if let Some(said) = known(store, &key) {
        return said;
    }
    let said = plugin.fills();
    if keeps {
        keep(store, &key, &said);
    }
    said
}

/// The same for the list of plugins. One that cannot say it has only its panel, which shows what is wrong.
pub fn fills_of(
    store: &Store,
    code: &str,
    program: impl Fn() -> Result<Command, String>,
) -> Vec<Place> {
    /// Those that were stopped. The list is read each time you come back to Sift, and must not wait for them again.
    static STOPPED: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
    let name = hash(&[code]);
    let stopped = |s: &Mutex<BTreeSet<String>>| s.lock().is_ok_and(|all| all.contains(&name));
    if stopped(&STOPPED) {
        return vec![Place::Panel];
    }
    let said = fills(store, code, true, &mut Runner::new(code, program));
    if !is_final(&said)
        && let Ok(mut all) = STOPPED.lock()
    {
        all.insert(name);
    }
    said.unwrap_or_else(|_| vec![Place::Panel])
}

fn run<P: Fn() -> Result<Command, String>>(
    plugin: &mut Runner<P>,
    fills: &[Place],
    seen: &Value,
) -> Answer {
    let adds = plugin.run(seen)?;
    if adds.fills != fills {
        return Err(NOT_THE_SAME.into());
    }
    Ok(adds)
}

pub fn one(
    store: &Store,
    code: &str,
    asked: &Asked,
    keeps: bool,
    program: impl Fn() -> Result<Command, String>,
) -> Answer {
    let key = asked.key(store, code).ok_or(NO_CODE)?;
    if let Some(said) = known(store, &key) {
        return said;
    }
    let seen = asked.seen(store).ok_or(NO_CODE)?;
    let mut plugin = Runner::new(code, program);
    let places = fills(store, code, keeps, &mut plugin)?;
    let said = run(&mut plugin, &places, &seen);
    if keeps {
        keep(store, &key, &said);
    }
    said
}

/// `may` is asked again right before each PR, because a round takes a while and you can change your list meanwhile.
pub fn all(
    store: &Store,
    code: &str,
    prs: &[Asked],
    may: impl Fn(&Asked) -> Result<(), String>,
    program: impl Fn() -> Result<Command, String>,
    time: Duration,
) -> Vec<Option<Said>> {
    let start = Instant::now();
    let mut plugin = Runner::new(code, program);
    let mut places: Option<Kept<Vec<Place>>> = None;
    let mut answer = |asked: &Asked| -> Option<Answer> {
        if let Err(no) = may(asked) {
            return Some(Err(no));
        }
        let Some(key) = asked.key(store, code) else {
            return Some(Err(NO_CODE.into()));
        };
        if let Some(said) = known(store, &key) {
            return Some(said);
        }
        if start.elapsed() > time {
            return None;
        }
        let Some(seen) = asked.seen(store) else {
            return Some(Err(NO_CODE.into()));
        };
        // One that cannot say this says nothing about any PR either.
        let places = match places.get_or_insert_with(|| fills(store, code, true, &mut plugin)) {
            Ok(places) => places,
            Err(why) => return Some(Err(why.clone())),
        };
        let said = run(&mut plugin, places, &seen);
        keep(store, &key, &said);
        Some(said)
    };
    prs.iter().map(|p| answer(p).map(Said::from)).collect()
}

#[cfg(test)]
#[path = "kept_tests.rs"]
mod tests;
