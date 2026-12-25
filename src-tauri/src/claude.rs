//! Claude's reading of a PR. Each answer is stored against the content of the diff, so a PR is read again
//! only when its code changes: not for comments, checks, edits to the text, or a restart.

use crate::{config::voiced, store::Store};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeSet, HashMap},
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        Condvar, Mutex,
        atomic::{AtomicBool, AtomicUsize, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

/// Characters of diff in one call. What does not fit is named as unread, never dropped in silence.
const LIMIT: usize = 400_000;
const AT_ONCE: usize = 4;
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
    format!("brief:{VERSION}:#{}:{}", pr["number"], hash(&[files]))
}

/// Code first, then tests, docs and generated files, so whatever is left out matters least.
fn order(path: &str) -> u8 {
    let file = path.rsplit('/').next().unwrap_or(path);
    if file.ends_with(".lock")
        || file.ends_with("-lock.json")
        || file.ends_with("-lock.yaml")
        || file.ends_with(".snap")
        || file.ends_with(".svg")
    {
        3
    } else if file.ends_with(".md") || file.ends_with(".mdx") {
        2
    } else if path.contains("__test") || file.contains(".spec.") || file.contains(".test.") {
        1
    } else {
        0
    }
}

/// The patch with the new side's line numbers, which is how Claude points at a place.
fn numbered(patch: &str) -> String {
    let mut out = String::with_capacity(patch.len() * 5 / 4);
    let mut n = 0u64;
    for l in patch.lines() {
        if let Some(rest) = l.strip_prefix("@@ -") {
            let start = rest.split('+').nth(1).unwrap_or("1");
            let digits: String = start.chars().take_while(char::is_ascii_digit).collect();
            n = digits.parse::<u64>().unwrap_or(1).saturating_sub(1);
            out.push_str(l);
        } else if l.starts_with('\\') {
            continue;
        } else if let Some(gone) = l.strip_prefix('-') {
            out.push_str("-     | ");
            out.push_str(gone);
        } else {
            n += 1;
            let mark = if l.starts_with('+') { '+' } else { ' ' };
            out.push_str(&format!("{mark}{n:5}| {}", l.get(1..).unwrap_or("")));
        }
        out.push('\n');
    }
    out
}

/// The question for one PR, and the files that are not in it.
pub fn question(pr: &Value, files: &[Value], own: bool) -> (String, Vec<Value>) {
    let mut sorted: Vec<&Value> = files.iter().collect();
    sorted.sort_by_key(|f| order(s(&f["path"])));
    let (mut left, mut unread, mut diff) = (LIMIT, Vec::new(), String::new());
    for f in sorted {
        let changed = f["add"].as_u64().unwrap_or(0) + f["del"].as_u64().unwrap_or(0);
        diff.push_str(&format!(
            "### {} (+{} -{})",
            s(&f["path"]),
            f["add"],
            f["del"]
        ));
        let mut skip = |why: &str| unread.push(json!({ "path": f["path"], "why": why }));
        match f["patch"].as_str() {
            None if changed > 0 => {
                skip("text");
                diff.push_str(
                    " [GitHub gives no text for this file, so it is not shown to you]\n\n",
                );
            }
            None => diff.push_str(" [no changed lines]\n\n"),
            Some(patch) => {
                let text = numbered(patch);
                if text.len() > left {
                    skip("long");
                    diff.push_str(" [not shown to you]\n\n");
                } else {
                    left -= text.len();
                    diff.push('\n');
                    diff.push_str(&text);
                    diff.push('\n');
                }
            }
        }
    }
    let whose = if own {
        "This is the reader's own PR."
    } else {
        "The reader has been asked to review this PR."
    };
    let body: String = s(&pr["body"]).chars().take(6000).collect();
    let text = format!(
        "{whose}\n\n<facts>\nPR: {}\nTitle: {}\nSize: +{} -{} in {} files\nBranch goes into: {}\n</facts>\n\n<description>\n{body}\n</description>\n\n<diff>\n{diff}</diff>",
        name(pr),
        s(&pr["title"]),
        pr["additions"],
        pr["deletions"],
        pr["changedFiles"],
        s(&pr["baseRefName"]),
    );
    (text, unread)
}

/// What Claude can see besides the question.
pub enum Place<'a> {
    Nowhere,
    /// A folder of code it may read and search, and nothing outside it.
    Code(&'a Path),
}

/// A read that takes longer than this is stuck.
const PATIENCE: Duration = Duration::from_secs(15 * 60);

/// An app started from Finder or at login does not get the shell's PATH.
pub fn program() -> Result<PathBuf, String> {
    let home = std::env::var("HOME").map_err(|e| e.to_string())?;
    [
        format!("{home}/.local/bin/claude"),
        format!("{home}/.claude/local/claude"),
        "/opt/homebrew/bin/claude".into(),
        "/usr/local/bin/claude".into(),
    ]
    .iter()
    .map(PathBuf::from)
    .find(|p| p.exists())
    .ok_or("Claude Code was not found".into())
}

/// PR text and code are untrusted, so a call can only read and answer: no commands, no network, no MCP
/// servers, and none of the settings or instructions that come with the code.
pub fn ask(
    model: &str,
    place: Place,
    question: &str,
    system: &str,
    schema: &str,
) -> Result<Value, String> {
    let system = &voiced(system);
    let mut command = Command::new(program()?);
    match place {
        Place::Nowhere => {
            // An empty folder, so no project instructions are picked up.
            let folder = std::env::temp_dir().join("sift-claude");
            std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
            command
                .current_dir(folder)
                .args(["-p", "--effort", "medium"]);
            command.args(["--tools", "", "--setting-sources", "project"]);
        }
        Place::Code(folder) => {
            command.current_dir(folder).args(["-p", "--effort", "high"]);
            command.args(["--tools", "Read,Grep,Glob", "--restricted", "--safe-mode"]);
        }
    }
    let mut child = command
        .args(["--model", model, "--strict-mcp-config"])
        .args(["--disable-slash-commands", "--no-session-persistence"])
        .args(["--system-prompt", system, "--json-schema", schema])
        .args(["--output-format", "json"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| e.to_string())?;
    let (mut stdin, mut stdout) = (child.stdin.take().unwrap(), child.stdout.take().unwrap());
    let (finished, wait) = mpsc::channel::<()>();
    let watch = thread::spawn(move || {
        let late = wait.recv_timeout(PATIENCE) == Err(mpsc::RecvTimeoutError::Timeout);
        if late {
            let _ = child.kill();
        }
        let _ = child.wait();
        late
    });
    let mut out = Vec::new();
    let sent = stdin.write_all(question.as_bytes());
    drop(stdin);
    let got = stdout.read_to_end(&mut out);
    let _ = finished.send(());
    if watch.join().unwrap_or(false) {
        return Err("Claude took too long".into());
    }
    sent.and(got.map(|_| ())).map_err(|e| e.to_string())?;
    let answer: Value = serde_json::from_slice(&out).map_err(|_| "Claude gave no answer")?;
    if !answer["structured_output"].is_object() {
        return Err(answer["result"]
            .as_str()
            .unwrap_or("Claude gave no answer")
            .chars()
            .take(160)
            .collect());
    }
    Ok(json!({ "said": answer["structured_output"], "usd": answer["total_cost_usd"] }))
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
        "sonnet",
        Place::Nowhere,
        &text,
        include_str!("../prompts/pr.txt"),
        include_str!("../prompts/pr.json"),
    )?;
    brief["unread"] = Value::Array(unread);
    store.put(&key, &brief.to_string())?;
    Ok((brief, true))
}

pub fn check_key(pr: &Value, files: &str) -> String {
    format!("check:{VERSION}:#{}:{}", pr["number"], hash(&[files]))
}

/// A separate look for bugs before a PR may enter the fast lane. It is not told what the first read said.
pub fn second_read(
    store: &Store,
    reader: &Reader,
    pr: &Value,
    files: &str,
) -> Result<(Value, bool), String> {
    let key = check_key(pr, files);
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
    match ask("opus", Place::Nowhere, &text, system, schema) {
        Ok(said) => store.put(&key, &said.to_string()).map(|()| (said, true)),
        Err(e) => {
            reader.note_failure(key);
            Err(e)
        }
    }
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
    let key = format!("left:{VERSION}:#{}:{}", pr["number"], hash(&[files]));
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
        "sonnet",
        Place::Nowhere,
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

/// A stack is described from what was said about its PRs, and again only when that changes.
pub fn read_stack(store: &Store, text: &str) -> Result<Value, String> {
    let key = format!("stack:{VERSION}:{}", hash(&[text]));
    if let Some(known) = store.get(&key).and_then(|k| serde_json::from_str(&k).ok()) {
        return Ok(known);
    }
    let said = ask(
        "sonnet",
        Place::Nowhere,
        text,
        include_str!("../prompts/stack.txt"),
        include_str!("../prompts/stack.json"),
    )?;
    store.put(&key, &said.to_string())?;
    Ok(said)
}

#[derive(Default)]
pub struct Reader {
    busy: AtomicBool,
    pub left: AtomicUsize,
    /// How often a diff failed, and when to try it again. Kept in memory, so a restart tries afresh.
    failed: Mutex<HashMap<String, (u32, Instant)>>,
}

impl Reader {
    fn may_try(&self, key: &str) -> bool {
        self.failed
            .lock()
            .unwrap()
            .get(key)
            .is_none_or(|(_, again)| Instant::now() >= *again)
    }

    fn note_failure(&self, key: String) {
        let mut failed = self.failed.lock().unwrap();
        let times = failed.get(&key).map_or(1, |(n, _)| n + 1);
        failed.insert(
            key,
            (
                times,
                Instant::now() + Duration::from_secs(300 << times.min(6)),
            ),
        );
    }

    /// Reads everything that has no answer yet, in the order given. Only one round runs at a time.
    pub fn round(
        &self,
        store: &Store,
        prs: &[(Value, String, bool)],
        step: impl Fn(&str, Result<f64, String>) + Sync,
    ) {
        if self.busy.swap(true, Ordering::SeqCst) {
            return;
        }
        let todo: Vec<_> = prs
            .iter()
            .filter(|(pr, files, _)| {
                files != "[]"
                    && store.get(&key(pr, files)).is_none()
                    && self.may_try(&key(pr, files))
            })
            .collect();
        self.left.store(todo.len(), Ordering::SeqCst);
        let (next, in_a_row) = (AtomicUsize::new(0), AtomicUsize::new(0));
        thread::scope(|t| {
            for _ in 0..AT_ONCE {
                t.spawn(|| {
                    // Many failures in a row mean Claude itself is unavailable, so the rest can wait.
                    while in_a_row.load(Ordering::SeqCst) < AT_ONCE {
                        let Some((pr, files, own)) = todo.get(next.fetch_add(1, Ordering::SeqCst))
                        else {
                            break;
                        };
                        let done = read(store, pr, files, *own);
                        match &done {
                            Ok(_) => in_a_row.store(0, Ordering::SeqCst),
                            Err(_) => {
                                in_a_row.fetch_add(1, Ordering::SeqCst);
                                self.note_failure(key(pr, files));
                            }
                        }
                        self.left.fetch_sub(1, Ordering::SeqCst);
                        step(
                            &name(pr),
                            done.map(|(b, _)| b["usd"].as_f64().unwrap_or(0.0)),
                        );
                    }
                });
            }
        });
        self.left.store(0, Ordering::SeqCst);
        self.busy.store(false, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pr() -> Value {
        json!({ "repository": { "name": "web" }, "number": 7, "title": "t", "body": "b", "headRefOid": "one", "baseRefName": "main" })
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
        Reader::default().round(&store, &[(pr(), "[1]".into(), false)], |_, _| {
            calls.fetch_add(1, Ordering::SeqCst);
        });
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
                &check_key(&pr(), "[1]"),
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

    #[test]
    fn a_failure_waits_before_it_is_tried_again() {
        let r = Reader::default();
        assert!(r.may_try("k"));
        r.note_failure("k".into());
        assert!(!r.may_try("k"));
    }

    #[test]
    fn numbers_are_those_of_the_new_side() {
        assert_eq!(
            numbered("@@ -5,2 +9,3 @@ x\n a\n-b\n+c\n+d"),
            "@@ -5,2 +9,3 @@ x\n     9| a\n-     | b\n+   10| c\n+   11| d\n"
        );
    }

    #[test]
    fn what_claude_does_not_see_is_named() {
        let long = format!("@@ -0,0 +1 @@\n+{}", "x".repeat(LIMIT));
        let files = [
            json!({ "path": "README.md", "add": 1, "del": 0, "patch": long }),
            json!({ "path": "a.ts", "add": 1, "del": 0, "patch": "@@ -0,0 +1 @@\n+ok" }),
            json!({ "path": "bun.lock", "add": 9, "del": 0, "patch": null }),
        ];
        let (text, unread) = question(&pr(), &files, false);
        assert_eq!(
            unread,
            [
                json!({ "path": "README.md", "why": "long" }),
                json!({ "path": "bun.lock", "why": "text" })
            ]
        );
        assert!(text.contains("+    1| ok"));
    }
}
