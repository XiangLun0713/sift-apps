//! A login shell for each repository. What it shows goes to the page of the terminal and nowhere else: it is not read,
//! kept or logged. What it is sent is what the page was typed.

use portable_pty::{Child, CommandBuilder, MasterPty, PtySize, native_pty_system};
use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    process::Command,
    sync::{
        Arc, Condvar, Mutex,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
    time::Duration,
};

/// The program waits while the page has this much to draw, so nothing piles up.
const MOST: usize = 1_000_000;

#[derive(Default)]
struct Flow {
    waiting: Mutex<usize>,
    less: Condvar,
}

impl Flow {
    fn add(&self, bytes: usize) {
        let mut waiting = self.waiting.lock().unwrap();
        while *waiting > MOST {
            let (next, late) = (self.less)
                .wait_timeout(waiting, Duration::from_secs(5))
                .unwrap();
            waiting = next;
            // A page that forgets to answer must not stop the shell for good.
            if late.timed_out() {
                *waiting = 0;
            }
        }
        *waiting += bytes;
    }
    fn took(&self, bytes: usize) {
        let mut waiting = self.waiting.lock().unwrap();
        *waiting = waiting.saturating_sub(bytes);
        self.less.notify_all();
    }
}

#[derive(Clone, Copy, serde::Deserialize)]
pub struct Size {
    pub cols: u16,
    pub rows: u16,
}
impl From<Size> for PtySize {
    fn from(size: Size) -> Self {
        Self {
            rows: size.rows.max(1),
            cols: size.cols.max(2),
            pixel_width: 0,
            pixel_height: 0,
        }
    }
}

pub struct Shell {
    pub id: u64,
    /// As `owner/name`. There is one shell for each.
    pub repo: String,
    /// Where it began. It can have gone elsewhere since.
    pub folder: PathBuf,
    /// The process, and with it the name of its session.
    pid: i32,
    master: Mutex<Box<dyn MasterPty + Send>>,
    typed: Mutex<mpsc::Sender<String>>,
    flow: Arc<Flow>,
    ended: Arc<AtomicBool>,
}

/// Your login shell with your own setup. An app that Finder opened has none of the three names set here.
fn login(folder: &Path) -> CommandBuilder {
    let mut command = CommandBuilder::new_default_prog();
    command.cwd(folder);
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");
    if command.get_env("LANG").is_none() {
        command.env("LANG", "en_US.UTF-8");
    }
    command
}

impl Shell {
    /// `show` gets what the shell writes, and says whether anybody still looks. `gone` runs once, when it has ended.
    pub fn start(
        (id, repo): (u64, &str),
        folder: &Path,
        size: Size,
        show: impl Fn(Vec<u8>) -> bool + Send + 'static,
        gone: impl FnOnce() + Send + 'static,
    ) -> Result<Arc<Self>, String> {
        Self::run((id, repo, folder), login(folder), size, show, gone).map_err(|e| e.to_string())
    }

    fn run(
        (id, repo, folder): (u64, &str, &Path),
        command: CommandBuilder,
        size: Size,
        show: impl Fn(Vec<u8>) -> bool + Send + 'static,
        gone: impl FnOnce() + Send + 'static,
    ) -> Result<Arc<Self>, Box<dyn std::error::Error + Send + Sync>> {
        let pair = native_pty_system().openpty(size.into())?;
        let mut reader = pair.master.try_clone_reader()?;
        let mut writer = pair.master.take_writer()?;
        let child = pair.slave.spawn_command(command)?;
        drop(pair.slave);
        let pid = child.process_id().ok_or("the shell has no process")? as i32;

        // Apart from the window, because a program that does not read would make it wait. The writer types a return
        // and ⌃D when it goes, so it stays for as long as the shell is kept, and by then the session has ended.
        let (typed, keys) = mpsc::channel::<String>();
        thread::spawn(move || {
            for text in keys {
                let _ = writer.write_all(text.as_bytes());
            }
        });
        let flow = Arc::new(Flow::default());
        let (shown, all_shown) = mpsc::channel::<()>();
        let slowly = flow.clone();
        thread::spawn(move || {
            let mut part = vec![0; 65_536];
            while let Ok(n @ 1..) = reader.read(&mut part) {
                slowly.add(n);
                if !show(part[..n].to_vec()) {
                    break;
                }
            }
            let _ = shown.send(());
        });
        let ended = Arc::new(AtomicBool::new(false));
        let over = ended.clone();
        thread::spawn(move || {
            wait(child);
            // What it left behind ends with it, before its number can belong to another process.
            finish(&[pid]);
            over.store(true, Ordering::SeqCst);
            let _ = all_shown.recv_timeout(Duration::from_millis(500));
            gone();
        });
        Ok(Arc::new(Self {
            id,
            repo: repo.into(),
            folder: folder.into(),
            pid,
            master: Mutex::new(pair.master),
            typed: Mutex::new(typed),
            flow,
            ended,
        }))
    }

    pub fn write(&self, text: String) -> Result<(), String> {
        (self.typed.lock().unwrap().send(text)).map_err(|_| "The shell has ended".into())
    }

    pub fn resize(&self, size: Size) -> Result<(), String> {
        let master = self.master.lock().unwrap();
        master.resize(size.into()).map_err(|e| e.to_string())
    }

    pub fn took(&self, bytes: usize) {
        self.flow.took(bytes);
    }

    pub fn has_ended(&self) -> bool {
        self.ended.load(Ordering::SeqCst)
    }

    /// The names of what runs in it now, beside the shell itself.
    pub fn runs(&self) -> Vec<String> {
        if self.has_ended() {
            return vec![];
        }
        let mut names: Vec<String> = (session(&[self.pid]).into_iter())
            .filter(|p| p.pid != self.pid)
            .map(|p| p.name)
            .collect();
        names.sort();
        names.dedup();
        names
    }
}

fn wait(mut child: Box<dyn Child + Send + Sync>) {
    let _ = child.wait();
}

/// Ends these shells and everything in their sessions. Letting go of the terminal is not enough: a program can ignore
/// that, or was started with `nohup`.
pub fn end(shells: &[Arc<Shell>]) {
    let live: Vec<i32> = (shells.iter())
        .filter(|s| !s.has_ended())
        .map(|s| s.pid)
        .collect();
    finish(&live);
}

struct Process {
    pid: i32,
    name: String,
}

fn session_of(pid: i32) -> i32 {
    // SAFETY: it only asks, and says -1 for a process that is gone.
    unsafe { libc::getsid(pid) }
}

/// Everything that still runs in these sessions. A session has the number of the shell that began it.
fn session(shells: &[i32]) -> Vec<Process> {
    let out = Command::new("/bin/ps")
        .args(["-axo", "pid=,stat=,comm="])
        .output()
        .map(|o| o.stdout)
        .unwrap_or_default();
    (String::from_utf8_lossy(&out).lines())
        .filter_map(|line| {
            let (pid, rest) = line.trim_start().split_once(' ')?;
            let (state, path) = rest.trim_start().split_once(' ')?;
            let pid = pid.parse().ok()?;
            // One that has ended and only waits to be counted holds nothing any more.
            if state.starts_with('Z') || !shells.contains(&session_of(pid)) {
                return None;
            }
            let name = path.trim().rsplit('/').next().unwrap_or_default();
            Some(Process {
                pid,
                name: name.into(),
            })
        })
        .collect()
}

fn finish(shells: &[i32]) {
    if shells.is_empty() {
        return;
    }
    for signal in [libc::SIGHUP, libc::SIGKILL] {
        // Asked for again each time, because a program can start another one while it ends.
        for again in 0..7 {
            let left = session(shells);
            if left.is_empty() {
                return;
            }
            for p in &left {
                // Asked once more for this one, because its number may belong to another process by now.
                if (signal == libc::SIGKILL || again == 0) && shells.contains(&session_of(p.pid)) {
                    // SAFETY: a signal to a process of a session that Sift began.
                    unsafe { libc::kill(p.pid, signal) };
                }
            }
            thread::sleep(Duration::from_millis(80));
        }
    }
}

#[cfg(test)]
mod tests;
