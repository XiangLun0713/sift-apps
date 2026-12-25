//! One question to Claude, and its answer.

use crate::config::voiced;
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::Duration,
};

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
