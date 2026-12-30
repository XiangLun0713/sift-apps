//! How a program of an AI service is run: the question through stdin, an end to its patience, and a folder with nothing
//! of yours in it.

use super::{
    Question, form,
    halt::{self, End},
};
use serde_json::Value;
use std::{
    fs,
    io::{Read, Write},
    os::unix::process::CommandExt,
    path::{Path, PathBuf},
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

/// Everything the program said, for its service to read.
pub fn run(command: &mut Command, text: &str, name: &str) -> Result<Vec<u8>, String> {
    let (finished, wait) = mpsc::channel();
    halt::listen(&finished)?;
    let mut child = command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        // A group of its own, so what the program starts can be ended with it.
        .process_group(0)
        .spawn()
        .map_err(|e| e.to_string())?;
    let (mut stdin, mut stdout) = (child.stdin.take().unwrap(), child.stdout.take().unwrap());
    let late = format!("{name} took too long");
    let watch = thread::spawn(move || {
        let cut = match wait.recv_timeout(PATIENCE) {
            Ok(End::Done) => None,
            Ok(End::Stopped) => Some(halt::STOPPED.to_string()),
            Err(_) => Some(late),
        };
        if cut.is_some() {
            // SAFETY: only a signal. The child is not waited for yet, so its number belongs to nobody else.
            unsafe { libc::killpg(child.id() as libc::pid_t, libc::SIGKILL) };
        }
        let _ = child.wait();
        cut
    });
    let mut out = Vec::new();
    let sent = stdin.write_all(text.as_bytes());
    drop(stdin);
    let got = stdout.read_to_end(&mut out);
    let _ = finished.send(End::Done);
    if let Some(why) = watch.join().unwrap_or(None) {
        return Err(why);
    }
    sent.and(got.map(|_| ())).map_err(|e| e.to_string())?;
    Ok(out)
}

pub fn ends_in(file: &Path, what: &str) -> bool {
    file.extension().is_some_and(|e| e == what)
}

/// Whether a file like this lies in a folder, so many folders deep. One that cannot be read may hold it.
pub fn holds(folder: &Path, deep: usize, is: &dyn Fn(&Path) -> bool) -> bool {
    match folder.read_dir() {
        Ok(all) => all.flatten().map(|f| f.path()).any(|f| {
            if f.is_dir() {
                deep > 1 && holds(&f, deep - 1, is)
            } else {
                is(&f)
            }
        }),
        Err(e) => e.kind() != std::io::ErrorKind::NotFound,
    }
}

const DESK: &str = "sift-ai-";

/// Takes away what a Sift that was stopped halfway left. One in use is younger than this, for no question takes so long.
fn sweep(place: &Path, old: Duration) {
    for desk in place.read_dir().into_iter().flatten().flatten() {
        let ours = desk.file_name().to_string_lossy().starts_with(DESK);
        let since = desk.metadata().and_then(|m| m.modified());
        if ours && since.is_ok_and(|t| t.elapsed().is_ok_and(|e| e >= old)) {
            let _ = fs::remove_dir_all(desk.path());
        }
    }
}

/// Call it once, when Sift starts.
pub fn tidy() {
    sweep(&std::env::temp_dir(), PATIENCE * 4);
}

/// A folder for one question, gone when it is answered. The program starts in an empty one inside it, so it finds no
/// instructions of a project, and what Sift tells it lies outside that.
pub struct Desk(PathBuf);

impl Desk {
    pub fn new() -> Result<Self, String> {
        static COUNT: AtomicUsize = AtomicUsize::new(0);
        let n = COUNT.fetch_add(1, Ordering::SeqCst);
        let desk = std::env::temp_dir().join(format!("{DESK}{}-{n}", std::process::id()));
        // One of an earlier Sift with the same number.
        let _ = fs::remove_dir_all(&desk);
        fs::create_dir_all(desk.join("empty")).map_err(|e| e.to_string())?;
        Ok(Self(desk))
    }

    pub fn folder(&self) -> &Path {
        &self.0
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_old_desks_are_taken_away() {
        let place = std::env::temp_dir().join(format!("sift-sweep-{}", std::process::id()));
        for name in ["sift-ai-1-0/empty", "other"] {
            fs::create_dir_all(place.join(name)).unwrap();
        }
        sweep(&place, PATIENCE);
        assert!(place.join("sift-ai-1-0").exists());
        sweep(&place, Duration::ZERO);
        assert!(!place.join("sift-ai-1-0").exists() && place.join("other").exists());
        fs::remove_dir_all(place).unwrap();
    }
}
