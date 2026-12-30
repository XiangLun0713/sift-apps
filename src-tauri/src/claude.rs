//! Claude's reading of a PR. Each answer is stored against the content of the diff, so a PR is read again
//! only when its code changes: not for comments, checks, edits to the text, a merge from main, or a restart.

use crate::{
    ai::{self, Place, Work, ask},
    questions,
    same::Same,
    store::Store,
    weigh,
};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeSet,
    sync::{Condvar, Mutex},
};

mod question;
mod reader;
pub use question::question;
pub use reader::Reader;

/// Raise this when a prompt changes enough that old answers should be replaced.
const VERSION: u32 = 1;

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

pub fn hash(parts: &[&str]) -> String {
    let mut h = Sha256::new();
    for p in parts {
        h.update(p.as_bytes());
        h.update([0]);
    }
    h.finalize()
        .iter()
        .take(12)
        .map(|b| format!("{b:02x}"))
        .collect()
}

pub fn name(pr: &Value) -> String {
    let r = &pr["repository"];
    format!(
        "{}/{}#{}",
        s(&r["owner"]["login"]),
        s(&r["name"]),
        pr["number"]
    )
}

/// Leaves the repository's name out, because a renamed repository is not new code.
pub fn key(pr: &Value, files: &str) -> String {
    brief_key(pr, &hash(&[files]))
}

/// The same for a diff whose hash is known, so a list of PRs needs no diffs.
pub fn brief_key(pr: &Value, code: &str) -> String {
    ai::shelf(
        Work::Read,
        format!("brief:{VERSION}:#{}:{code}", pr["number"]),
    )
}

/// A PR you open while the background is reading it waits for that answer, so nothing is paid for twice.
pub struct Turn(String);
static BUSY: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
static DONE: Condvar = Condvar::new();

impl Turn {
    pub fn take(key: &str) -> Self {
        let mut busy = BUSY.lock().unwrap();
        while busy.contains(key) {
            busy = DONE.wait(busy).unwrap();
        }
        busy.insert(key.into());
        Self(key.into())
    }
}

impl Drop for Turn {
    fn drop(&mut self) {
        BUSY.lock().unwrap().remove(&self.0);
        DONE.notify_all();
    }
}

/// Reads one PR, unless this very diff was read before. Says whether Claude was asked.
pub fn read(store: &Store, pr: &Value, files: &str, own: bool) -> Result<(Value, bool), String> {
    let key = key(pr, files);
    let known = || store.get(&key).and_then(|k| serde_json::from_str(&k).ok());
    if let Some(known) = known() {
        return Ok((known, false));
    }
    let _turn = Turn::take(&key);
    if let Some(known) = known() {
        return Ok((known, false));
    }
    let list: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    if list.is_empty() {
        return Err("no changed files".into());
    }
    let (text, unread) = question(pr, &list, own);
    let mut brief = ask(
        Work::Read,
        Place::Nowhere,
        &key,
        &text,
        include_str!("../prompts/pr.txt"),
        include_str!("../prompts/pr.json"),
    )?;
    brief["unread"] = Value::Array(unread);
    store.put(&key, &brief.to_string())?;
    Ok((brief, true))
}

pub fn check_key(pr: &Value, code: &str) -> String {
    ai::shelf(
        Work::Check,
        format!("check:{VERSION}:#{}:{code}", pr["number"]),
    )
}

/// A separate look for bugs before a PR may enter the fast lane. It is not told what the first read said.
pub fn second_read(
    store: &Store,
    reader: &Reader,
    pr: &Value,
    files: &str,
) -> Result<(Value, bool), String> {
    let key = check_key(pr, &hash(&[files]));
    if let Some(known) = store.get(&key).and_then(|k| serde_json::from_str(&k).ok()) {
        return Ok((known, false));
    }
    if !reader.may_try(&key) {
        return Err("waiting to try again".into());
    }
    let list: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    let (text, _) = question(pr, &list, false);
    let (system, schema) = (
        include_str!("../prompts/check.txt"),
        include_str!("../prompts/check.json"),
    );
    match ask(Work::Check, Place::Nowhere, &key, &text, system, schema) {
        Ok(said) => store.put(&key, &said.to_string()).map(|()| (said, true)),
        Err(e) => {
            reader.note_failure(key);
            Err(e)
        }
    }
}

fn left_key(pr: &Value, code: &str) -> String {
    ai::shelf(
        Work::Read,
        format!("left:{VERSION}:#{}:{code}", pr["number"]),
    )
}

/// What Claude thinks is left to do on your own draft. It runs once for each version of the code, and again
/// only when you ask, because the description and the comments can change by themselves.
pub fn left(
    store: &Store,
    pr: &Value,
    files: &str,
    talk: impl Fn() -> Result<String, String>,
    how: Ask,
) -> Result<Option<Value>, String> {
    let key = left_key(pr, &hash(&[files]));
    let known = store.get(&key).and_then(|k| serde_json::from_str(&k).ok());
    if how == Ask::Never || (how == Ask::Once && known.is_some()) {
        return Ok(known);
    }
    let list: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    if list.is_empty() {
        return Err("no changed files".into());
    }
    let (text, _) = question(pr, &list, true);
    let text = format!("{text}\n\n<talk>\n{}\n</talk>", talk()?);
    let said = ask(
        Work::Read,
        Place::Nowhere,
        &key,
        &text,
        include_str!("../prompts/left.txt"),
        include_str!("../prompts/left.json"),
    )?;
    store.put(&key, &said.to_string())?;
    Ok(Some(said))
}

#[derive(Clone, Copy, PartialEq)]
pub enum Ask {
    /// Only what is stored.
    Never,
    /// When nothing is stored yet.
    Once,
    Again,
}

/// Stores what was said about one version of a diff for a later one with the same changes by the author. An
/// answer that points at a line which is gone stays behind.
pub fn carry(store: &Store, pr: &Value, was: &str, now: &str, same: &Same) {
    let keys = |files: &str| {
        let code = hash(&[files]);
        [
            (brief_key(pr, &code), "/said/read"),
            (check_key(pr, &code), "/said/bugs"),
            (questions::key(pr, files), "/questions"),
            // Points at no lines.
            (left_key(pr, &code), "/none"),
        ]
    };
    for ((old, places), (new, _)) in keys(was).into_iter().zip(keys(now)) {
        let known = store.get(&old);
        let Some(mut said) = known.and_then(|k| serde_json::from_str::<Value>(&k).ok()) else {
            continue;
        };
        if said
            .pointer_mut(places)
            .is_none_or(|p| same.place(p).is_some())
        {
            let _ = store.put(&new, &said.to_string());
        }
    }
    weigh::carry(store, pr, was, now, same);
}

fn stack_key(text: &str) -> String {
    ai::shelf(Work::Read, format!("stack:{VERSION}:{}", hash(&[text])))
}

/// A stack is described from what was said about its PRs, and again only when that changes.
pub fn read_stack(store: &Store, text: &str) -> Result<Value, String> {
    let key = stack_key(text);
    if let Some(known) = store.get(&key).and_then(|k| serde_json::from_str(&k).ok()) {
        return Ok(known);
    }
    let said = ask(
        Work::Read,
        Place::Nowhere,
        &key,
        text,
        include_str!("../prompts/stack.txt"),
        include_str!("../prompts/stack.json"),
    )?;
    store.put(&key, &said.to_string())?;
    Ok(said)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::testing;
    use serde_json::json;
    use std::{
        sync::atomic::{AtomicUsize, Ordering},
        thread,
        time::Duration,
    };

    fn pr() -> Value {
        json!({ "repository": { "name": "web" }, "number": 7, "title": "t", "body": "b", "headRefOid": "one", "baseRefName": "main" })
    }

    #[test]
    fn asks_as_it_always_did() {
        let (pr, files) = (testing::pr(), testing::files());
        let code = hash(&[&files]);
        testing::unchanged("read", |store, _| {
            (key(&pr, &files), read(store, &pr, &files, true).unwrap().0)
        });
        testing::unchanged("check", |store, _| {
            let said = second_read(store, &Reader::default(), &pr, &files);
            (check_key(&pr, &code), said.unwrap().0)
        });
        testing::unchanged("left", |store, _| {
            let said = left(store, &pr, &files, || Ok("robin: ok".into()), Ask::Once);
            (left_key(&pr, &code), said.unwrap().unwrap())
        });
        testing::unchanged("stack", |store, _| {
            (
                stack_key("1. Add a cart"),
                read_stack(store, "1. Add a cart").unwrap(),
            )
        });
    }

    #[test]
    fn the_key_follows_the_code_and_nothing_else() {
        let before = key(&pr(), "[1]");
        let mut later = pr();
        for (field, value) in [
            ("headRefOid", "two"),
            ("title", "new"),
            ("body", "new"),
            ("updatedAt", "now"),
        ] {
            later[field] = value.into();
        }
        later["repository"]["name"] = "renamed".into();
        assert_eq!(key(&later, "[1]"), before);
        assert_ne!(key(&pr(), "[2]"), before);
    }

    #[test]
    fn a_known_diff_never_asks_claude() {
        let store = Store::memory();
        store
            .put(&key(&pr(), "[1]"), r#"{"said":{"think":"known"}}"#)
            .unwrap();
        let (brief, asked) = read(&store, &pr(), "[1]", false).unwrap();
        assert_eq!((s(&brief["said"]["think"]), asked), ("known", false));
        let calls = AtomicUsize::new(0);
        Reader::default().round(
            &store,
            &[(pr(), "[1]".into(), false)],
            |_| true,
            |_, _| {
                calls.fetch_add(1, Ordering::SeqCst);
            },
        );
        assert_eq!(calls.into_inner(), 0);
    }

    #[test]
    fn a_second_reader_waits_and_gets_the_same_answer() {
        let store = Store::memory();
        let turn = Turn::take(&key(&pr(), "[9]"));
        thread::scope(|t| {
            let late = t.spawn(|| read(&store, &pr(), "[9]", false));
            thread::sleep(Duration::from_millis(50));
            assert!(!late.is_finished());
            store.put(&key(&pr(), "[9]"), r#"{"said":1}"#).unwrap();
            drop(turn);
            assert_eq!(late.join().unwrap(), Ok((json!({ "said": 1 }), false)));
        });
    }

    #[test]
    fn a_checked_diff_is_not_checked_again() {
        let store = Store::memory();
        store
            .put(
                &check_key(&pr(), &hash(&["[1]"])),
                r#"{"said":{"bugs":[],"hold":""}}"#,
            )
            .unwrap();
        let (_, asked) = second_read(&store, &Reader::default(), &pr(), "[1]").unwrap();
        assert!(!asked);
    }

    /// `SIFT_PR=owner/repo/1 cargo test left_on_a_real_pr -- --ignored --nocapture` asks Claude.
    #[test]
    #[ignore = "asks Claude"]
    fn left_on_a_real_pr() {
        use crate::{github, pr::PrRef};
        testing::for_real();
        for name in std::env::var("SIFT_PR").unwrap().split(',') {
            let store = Store::memory();
            let pr = github::one(&PrRef::parse(&format!("sift://pr/{name}")).unwrap()).unwrap();
            let files = github::files(&store, &pr).unwrap();
            let said = left(&store, &pr, &files, || github::talk(&pr), Ask::Once).unwrap();
            println!("{name}: {:#}", said.unwrap());
        }
    }

    #[test]
    fn what_is_left_is_asked_once_for_the_same_code() {
        let store = Store::memory();
        let talk = || panic!("Claude would have been asked");
        assert_eq!(left(&store, &pr(), "[1]", talk, Ask::Never), Ok(None));
        let key = format!("left:{VERSION}:#7:{}", hash(&["[1]"]));
        store.put(&key, r#"{"said":{"items":[]}}"#).unwrap();
        for how in [Ask::Never, Ask::Once] {
            assert!(left(&store, &pr(), "[1]", talk, how).unwrap().is_some());
        }
    }
}
