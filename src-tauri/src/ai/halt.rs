//! Stopping work that you asked an AI for. The program that answers is stopped too, with all it started.

use std::{
    cell::RefCell,
    collections::BTreeMap,
    sync::{Arc, Mutex, MutexGuard, PoisonError, mpsc::Sender},
};

pub const STOPPED: &str = "It was stopped";

/// Why the wait for a program is over.
pub enum End {
    Done,
    Stopped,
}

#[derive(Default)]
struct State {
    stopped: bool,
    /// The wait for the program that runs now.
    wait: Option<Sender<End>>,
}

#[derive(Clone, Default)]
struct Halt(Arc<Mutex<State>>);
impl Halt {
    fn state(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

static ALL: Mutex<BTreeMap<String, Halt>> = Mutex::new(BTreeMap::new());
fn all() -> MutexGuard<'static, BTreeMap<String, Halt>> {
    ALL.lock().unwrap_or_else(PoisonError::into_inner)
}
thread_local! {
    /// The work that this thread does.
    static HERE: RefCell<Option<Halt>> = const { RefCell::new(None) };
}

/// Threads are used again, so what one was doing is forgotten also after an early way out.
struct Doing<'a>(&'a str);
impl Drop for Doing<'_> {
    fn drop(&mut self) {
        HERE.set(None);
        all().remove(self.0);
    }
}

/// Does work that `stop` can end. `run` names this one time, not the PR, so a stop can never end the next one. All of
/// the work has to stay on this thread.
pub fn can_stop<T>(run: &str, work: impl FnOnce() -> T) -> T {
    let halt = all().entry(run.into()).or_default().clone();
    HERE.set(Some(halt));
    let _doing = Doing(run);
    work()
}

/// Ends the program that runs for this work, and lets it start no other. It can come before the work has begun, so it is
/// kept until then. One that comes after the end stays, which is a few bytes.
pub fn stop(run: &str) {
    let halt = all().entry(run.into()).or_default().clone();
    let mut state = halt.state();
    state.stopped = true;
    if let Some(wait) = state.wait.take() {
        let _ = wait.send(End::Stopped);
    }
}

pub fn is_stopped() -> bool {
    HERE.with_borrow(|h| h.as_ref().is_some_and(|h| h.state().stopped))
}

/// For the parts that no program answers, such as getting the code, which run to their own end.
pub fn check() -> Result<(), String> {
    if is_stopped() {
        Err(STOPPED.into())
    } else {
        Ok(())
    }
}

/// Call it before a program starts. An error means that it may not.
pub fn listen(wait: &Sender<End>) -> Result<(), String> {
    HERE.with_borrow(|h| {
        let Some(halt) = h else { return Ok(()) };
        let mut state = halt.state();
        if state.stopped {
            return Err(STOPPED.into());
        }
        state.wait = Some(wait.clone());
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::{super::run::run, *};
    use std::{
        process::Command,
        thread,
        time::{Duration, Instant},
    };

    /// As a service that is a script and starts the real program.
    fn sleeps() -> Result<Vec<u8>, String> {
        run(
            Command::new("sh").args(["-c", "sleep 20; true"]),
            "",
            "Claude",
        )
    }

    #[test]
    fn a_stop_ends_the_program_and_starts_no_other() {
        let began = Instant::now();
        let work = thread::spawn(|| can_stop("run 1", || (sleeps(), is_stopped(), sleeps())));
        thread::sleep(Duration::from_millis(200));
        stop("run 2");
        assert!(!work.is_finished());
        stop("run 1");
        let stopped = Err(STOPPED.to_string());
        assert_eq!(work.join().unwrap(), (stopped.clone(), true, stopped));
        assert!(began.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn a_stop_that_comes_first_counts_and_only_for_its_own_run() {
        stop("run 3");
        assert_eq!(can_stop("run 3", check), Err(STOPPED.into()));
        assert_eq!(can_stop("run 4", check), Ok(()));
        assert!(!is_stopped());
        assert!(!all().contains_key("run 3"));
    }
}
