//! Stopping work that you asked an AI for. The program that answers is stopped too, so nothing goes on unseen.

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
struct Doing<'a>(&'a str, Halt);
impl Drop for Doing<'_> {
    fn drop(&mut self) {
        HERE.set(None);
        let mut all = all();
        // After a stop, a newer one can stand under the same name.
        if all
            .get(self.0)
            .is_some_and(|h| Arc::ptr_eq(&h.0, &self.1.0))
        {
            all.remove(self.0);
        }
    }
}

/// Does work that `stop` can end by this name. All of it has to stay on this thread.
pub fn can_stop<T>(name: &str, work: impl FnOnce() -> T) -> T {
    let halt = Halt::default();
    all().insert(name.into(), halt.clone());
    HERE.set(Some(halt.clone()));
    let _doing = Doing(name, halt);
    work()
}

/// Ends the program that runs for this work, and lets it start no other.
pub fn stop(name: &str) {
    let halt = all().get(name).cloned();
    if let Some(halt) = halt {
        let mut state = halt.state();
        state.stopped = true;
        if let Some(wait) = state.wait.take() {
            let _ = wait.send(End::Stopped);
        }
    }
}

pub fn is_stopped() -> bool {
    HERE.with_borrow(|h| h.as_ref().is_some_and(|h| h.state().stopped))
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

    fn sleeps() -> Result<Vec<u8>, String> {
        run(Command::new("sleep").arg("20"), "", "Claude")
    }

    #[test]
    fn a_stop_ends_the_program_and_starts_no_other() {
        let began = Instant::now();
        let work = thread::spawn(|| can_stop("acme/web#1", || (sleeps(), is_stopped(), sleeps())));
        thread::sleep(Duration::from_millis(200));
        stop("acme/web#2");
        assert!(!work.is_finished());
        stop("acme/web#1");
        let stopped = Err(STOPPED.to_string());
        assert_eq!(work.join().unwrap(), (stopped.clone(), true, stopped));
        assert!(began.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn a_stop_is_for_this_time_only() {
        can_stop("acme/web#3", || stop("acme/web#3"));
        assert!(!is_stopped());
        assert!(can_stop("acme/web#3", || !is_stopped()));
        // The one that was stopped can end after the next one began.
        let old = can_stop("acme/web#4", || HERE.with_borrow(Clone::clone).unwrap());
        can_stop("acme/web#4", || {
            all().insert("acme/web#4".into(), Halt::default());
            drop(Doing("acme/web#4", old));
            assert!(all().contains_key("acme/web#4"));
        });
        all().remove("acme/web#4");
    }
}
