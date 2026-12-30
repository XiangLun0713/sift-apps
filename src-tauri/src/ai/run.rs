//! How a program of an AI service is run: the question through stdin, an end to its patience, and a folder with nothing
//! of yours in it.

use super::{Question, form};
use crate::workers::Room;
use serde_json::Value;
use std::{
    fs,
    io::{Read, Write},
    path::PathBuf,
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicUsize, Ordering},
        mpsc,
    },
    thread,
    time::Duration,
};

/// A read that takes longer than this is stuck.
const PATIENCE: Duration = Duration::from_secs(15 * 60);
/// Each is a program of its own, so only so many run at once. Four of them can be the round in the background.
static ROOM: Room = Room::of(8);

/// Everything the program said, for its service to read.
pub fn run(command: &mut Command, text: &str, name: &str) -> Result<Vec<u8>, String> {
    let _seat = ROOM.enter();
    let mut child = command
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
    let sent = stdin.write_all(text.as_bytes());
    drop(stdin);
    let got = stdout.read_to_end(&mut out);
    let _ = finished.send(());
    if watch.join().unwrap_or(false) {
        return Err(format!("{name} took too long"));
    }
    sent.and(got.map(|_| ())).map_err(|e| e.to_string())?;
    Ok(out)
}

/// A folder for one question, gone when it is answered. The program starts in an empty one inside it, so it finds no
/// instructions of a project, and what Sift tells it lies outside that.
pub struct Desk(PathBuf);

impl Desk {
    pub fn new() -> Result<Self, String> {
        static COUNT: AtomicUsize = AtomicUsize::new(0);
        let n = COUNT.fetch_add(1, Ordering::SeqCst);
        let desk = std::env::temp_dir().join(format!("sift-ai-{}-{n}", std::process::id()));
        // One of an earlier Sift with the same number.
        let _ = fs::remove_dir_all(&desk);
        fs::create_dir_all(desk.join("empty")).map_err(|e| e.to_string())?;
        Ok(Self(desk))
    }

    pub fn empty(&self) -> PathBuf {
        self.0.join("empty")
    }

    /// A lock can be in here, so without it nothing is asked.
    pub fn put(&self, name: &str, text: &str) -> Result<PathBuf, String> {
        let file = self.0.join(name);
        fs::write(&file, text).map_err(|e| e.to_string())?;
        Ok(file)
    }
}

impl Drop for Desk {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

pub fn short(text: &str) -> String {
    text.chars().take(160).collect()
}

/// Reads an answer that is text, and takes it only when it has the form that was asked for.
pub fn in_form(text: &str, question: &Question, name: &str) -> Result<Value, String> {
    let text = text.trim();
    let bare = (text.strip_prefix("```json").or(text.strip_prefix("```")))
        .and_then(|t| t.strip_suffix("```"))
        .unwrap_or(text);
    let odd = || format!("{name} gave an answer that Sift cannot read");
    let said: Value = serde_json::from_str(bare).map_err(|_| odd())?;
    let form: Value = serde_json::from_str(question.form).map_err(|e| e.to_string())?;
    if form::fits(&form, &said) {
        Ok(said)
    } else {
        Err(odd())
    }
}
