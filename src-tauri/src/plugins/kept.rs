//! What plugins said, kept with the other documents. So a plugin runs again only when its code or the PR changed.

use super::engine::{Answer, Part, Runner, VERSION, is_final};
use crate::{claude::hash, github, pr::PrRef, store::Store};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    process::Command,
    time::{Duration, Instant},
};

/// For all PRs together. The rest of them can have a round of their own.
pub const ROUND: Duration = Duration::from_secs(20);
const NO_CODE: &str = "Sift does not have the code of this PR yet. Open it again in a moment.";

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
    Parts { parts: Vec<Part> },
    Problem { problem: String },
}

impl From<Answer> for Said {
    fn from(said: Answer) -> Self {
        match said {
            Ok(parts) => Self::Parts { parts },
            Err(problem) => Self::Problem { problem },
        }
    }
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
            let patch = f.patch.as_deref().unwrap_or_default();
            let of = |sign: char| -> Vec<&str> {
                (patch.split('\n'))
                    .filter_map(|l| l.strip_prefix(sign))
                    .collect()
            };
            json!({ "path": f.path, "added": of('+'), "removed": of('-') })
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

fn known(store: &Store, key: &str) -> Option<Answer> {
    serde_json::from_str(&store.get(key)?).ok()
}

fn keep(store: &Store, key: &str, said: &Answer) {
    if let (true, Ok(text)) = (is_final(said), serde_json::to_string(said)) {
        // Without it the plugin only runs once more.
        let _ = store.put(key, &text);
    }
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
    let said = Runner::new(code, program).run(&asked.seen(store).ok_or(NO_CODE)?);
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
        let said = match asked.seen(store) {
            Some(seen) => plugin.run(&seen),
            None => return Some(Err(NO_CODE.into())),
        };
        keep(store, &key, &said);
        Some(said)
    };
    prs.iter().map(|p| answer(p).map(Said::from)).collect()
}

#[cfg(test)]
#[path = "kept_tests.rs"]
mod tests;
