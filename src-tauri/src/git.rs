//! Git as Sift reads your own copies with it. What a repository says in its settings cannot start a program or reach out.

use std::{
    io::Read,
    path::Path,
    process::{Child, ChildStdout, Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

/// Git reads its settings before anything else, and they can name a file that never ends.
const LONGEST: Duration = Duration::from_secs(10);
/// For what goes through a lot of code.
pub const LONG: Duration = Duration::from_secs(60);

pub fn command(dir: &Path) -> Command {
    let mut git = Command::new("/usr/bin/git");
    git.current_dir(dir)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_OPTIONAL_LOCKS", "0")
        // Git would fetch what a partial copy misses, one file at a time. These two win over the settings, and an older
        // git knows only the first.
        .env("GIT_ALLOW_PROTOCOL", "none")
        .env("GIT_NO_LAZY_FETCH", "1")
        .args(["-c", "core.fsmonitor=false", "-c", "core.quotePath=false"])
        .args(["-c", "core.hooksPath=/dev/null"])
        .args(["-c", "log.showSignature=false"])
        .stdin(Stdio::null())
        .stderr(Stdio::null());
    git
}

/// What git says, or the first line of why it did not.
pub fn say(dir: &Path, args: &[&str]) -> Result<String, String> {
    within(LONGEST, dir, args)
}

/// Takes what a child says as it comes. Nothing when it did not end in time, and then the child is stopped.
pub fn take<T: Send + 'static>(
    longest: Duration,
    child: &mut Child,
    read: impl FnOnce(ChildStdout) -> T + Send + 'static,
) -> Option<T> {
    let from = child.stdout.take()?;
    let (tell, told) = mpsc::channel();
    thread::spawn(move || tell.send(read(from)));
    let said = told.recv_timeout(longest).ok();
    if said.is_none() {
        let _ = child.kill();
        let _ = child.wait();
    }
    said
}

fn within(longest: Duration, dir: &Path, args: &[&str]) -> Result<String, String> {
    let mut child = command(dir)
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    // Read meanwhile, because git waits when nobody takes what it says.
    fn all(from: Option<impl Read + Send + 'static>) -> thread::JoinHandle<String> {
        thread::spawn(move || {
            let mut said = Vec::new();
            let _ = from.map(|mut f| f.read_to_end(&mut said));
            String::from_utf8_lossy(&said).into_owned()
        })
    }
    let (said, error) = (all(child.stdout.take()), all(child.stderr.take()));
    let start = Instant::now();
    let done = loop {
        if let Some(done) = child.try_wait().map_err(|e| e.to_string())? {
            break done;
        }
        if start.elapsed() > longest {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("Git took too long in {}", dir.display()));
        }
        thread::sleep(Duration::from_millis(2));
    };
    if done.success() {
        return Ok(said.join().unwrap_or_default());
    }
    let error = error.join().unwrap_or_default();
    Err(error.lines().next().unwrap_or("failed").to_string())
}

#[cfg(test)]
mod tests;
