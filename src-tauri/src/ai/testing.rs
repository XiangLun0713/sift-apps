//! What the tests of every question share: a made-up PR, and a program that stands in for an AI service.

use super::claude::Claude;
use crate::{claude::hash, store::Store};
use serde_json::{Value, json};
use std::{
    cell::RefCell,
    fs,
    os::unix::fs::symlink,
    path::{Path, PathBuf},
    sync::atomic::{AtomicUsize, Ordering},
};

thread_local! {
    static HERE: RefCell<Option<Claude>> = const { RefCell::new(None) };
}

/// Who answers on this thread. Without one the door stays shut, so no test ever reaches the real Claude by mistake.
pub fn here() -> Option<Claude> {
    HERE.with_borrow(Clone::clone)
}

/// Only for the tests that you run by hand because they ask the real Claude.
pub fn for_real() {
    HERE.set(Some(Claude::default()));
}

/// How a program was started, and what it was asked.
pub struct Start {
    pub args: Vec<String>,
    pub folder: PathBuf,
    /// The names of all that lies in that folder.
    pub seen: String,
    pub question: String,
    /// What lies in the files that its arguments name, and what it is told besides the arguments.
    pub more: String,
}

/// A program in a folder of its own that writes down each start and always gives the same answer.
pub struct StandIn {
    pub folder: PathBuf,
}

impl StandIn {
    pub fn saying(answer: &str) -> Self {
        static COUNT: AtomicUsize = AtomicUsize::new(0);
        let n = COUNT.fetch_add(1, Ordering::SeqCst);
        let folder = std::env::temp_dir().join(format!("sift-stand-in-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(folder.join("code")).unwrap();
        fs::write(folder.join("code/cart.ts"), "secret").unwrap();
        fs::write(folder.join("answer"), answer).unwrap();
        // A link, because a script that was only just written can still be open in another test's child.
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("src/ai/stand-in.sh");
        symlink(script, folder.join("program")).unwrap();
        Self { folder }
    }

    pub fn program(&self) -> PathBuf {
        self.folder.join("program")
    }

    /// A folder with code in it.
    pub fn code(&self) -> PathBuf {
        self.folder.join("code").canonicalize().unwrap()
    }

    pub fn starts(&self) -> Vec<Start> {
        let read =
            |what: &str, n: usize| fs::read_to_string(self.folder.join(format!("{what}.{n}")));
        (1..)
            .map_while(|n| {
                let args = read("args", n).ok()?;
                Some(Start {
                    args: args.split_terminator('\0').map(str::to_string).collect(),
                    folder: read("folder", n).unwrap().trim_end().into(),
                    seen: read("seen", n).unwrap(),
                    question: read("question", n).unwrap(),
                    more: read("more", n).unwrap(),
                })
            })
            .collect()
    }
}

impl Drop for StandIn {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.folder);
    }
}

pub fn pr() -> Value {
    json!({
        "repository": { "name": "web", "owner": { "login": "acme" } }, "number": 7,
        "title": "Add a cart", "body": "It holds what you buy.", "headRefOid": "one", "baseRefName": "main",
        "additions": 2, "deletions": 1, "changedFiles": 1,
    })
}

pub fn files() -> String {
    let patch = "@@ -5,2 +5,3 @@\n const a = 1;\n-gone();\n+const b = 2;\n+return a;";
    json!([{ "path": "src/cart.ts", "add": 2, "del": 1, "patch": patch }]).to_string()
}

/// What the author of that PR is not sure about, and where an earlier read of it said to look.
pub const DOUBTS: &str = r#"[{"path":"src/cart.ts","line":7,"say":"Right?"}]"#;
pub const READ: &str = r#"{"said":{"read":[{"path":"src/cart.ts","line":6}]}}"#;

/// One answer that has something of every form.
fn answer() -> Value {
    let at = json!({ "path": "src/cart.ts", "line": 6, "tag": "S", "why": "It is never used." });
    let with = |more: Value| {
        let mut all = at.clone();
        (all.as_object_mut().unwrap()).extend(more.as_object().unwrap().clone());
        all
    };
    json!({ "result": "done", "total_cost_usd": 0.25, "structured_output": {
        "think": "A cart.", "read": [at], "bugs": [], "items": [], "lines": [{ "line": "No unused names" }],
        "title": "Add a cart", "body": "It holds things.",
        "findings": [with(json!({ "what": "b is unused" }))],
        "verdicts": [with(json!({ "number": 1, "holds": true }))],
        "comments": [{ "number": 1, "text": "Is b used?" }],
        "questions": [with(json!({ "lines": 1, "code": "const b = 2;", "question": "Is b used?", "comment": "" }))],
    } })
}

/// Does some work while the program that stands in gives this answer. Tells how it was started, too.
pub fn answering<T>(said: &Value, work: impl FnOnce() -> T) -> (T, Vec<Start>) {
    let answer = json!({ "structured_output": said, "total_cost_usd": 0.25 });
    let program = StandIn::saying(&answer.to_string());
    HERE.set(Some(Claude {
        program: Some(program.program()),
        ..Claude::default()
    }));
    let done = work();
    HERE.set(None);
    (done, program.starts())
}

/// Asks one question, and compares every start of the program, the key and what came out with `today.json`. That file
/// was written by the code from before there was a door, so nobody pays again for an answer they have. When you change
/// a prompt or a model on purpose, put in what the failure says, and think about `VERSION`.
pub fn unchanged(name: &str, work: impl FnOnce(&Store, &Path) -> (String, Value)) {
    let program = StandIn::saying(&answer().to_string());
    let store = Store::memory();
    HERE.set(Some(Claude {
        program: Some(program.program()),
        ..Claude::default()
    }));
    let (key, gives) = work(&store, &program.code());
    HERE.set(None);
    let short = |text: &str| match text.len() {
        0..=60 => text.to_string(),
        _ => format!("hash:{}", hash(&[text])),
    };
    let starts: Vec<Value> = (program.starts().iter())
        .map(|s| {
            let in_code = s.folder == program.code();
            assert_ne!(in_code, s.seen.is_empty(), "{name}: {}", s.seen);
            let args: Vec<String> = (s.args.iter())
                .map(|a| {
                    if a.is_empty() {
                        "\"\"".into()
                    } else {
                        short(a)
                    }
                })
                .collect();
            json!({ "code": in_code, "args": args.join(" "), "question": hash(&[&s.question]) })
        })
        .collect();
    let now = json!({
        "starts": starts, "key": key, "gives": hash(&[&gives.to_string()]),
        "stored": store.get(&key).map(|s| hash(&[&s])),
    });
    let today: Value = serde_json::from_str(include_str!("today.json")).unwrap();
    assert_eq!(now, today[name], "{name} is now {now}");
}
