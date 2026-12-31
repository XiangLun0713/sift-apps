//! The threads that commands run on. Most commands wait for `gh`, and some wait a minute for Claude. Tauri has one thread
//! for each processor, and a command that waits keeps its thread. After opening a few PRs in a row all of them waited, and
//! then nothing got an answer: not the list, not a draft to save, not an approval.

use std::{
    collections::BTreeSet,
    sync::{Condvar, Mutex},
};
use tokio::runtime::{Builder, Runtime};

/// More than ever wait at once. A thread with nothing to do costs no time and next to no memory.
const THREADS: usize = 64;

fn threads() -> std::io::Result<Runtime> {
    Builder::new_multi_thread()
        .worker_threads(THREADS)
        .thread_name("command")
        .enable_all()
        .build()
}

/// Call it before anything uses Tauri. Without these threads Sift still works, on those that Tauri makes itself.
pub fn start() {
    if let Ok(runtime) = threads() {
        tauri::async_runtime::set(runtime.handle().clone());
        // It has to stay for as long as Sift runs.
        std::mem::forget(runtime);
    }
}

/// How many may do one kind of work at once. With this many threads nothing else would stop sixty programs at a time.
pub struct Room {
    free: Mutex<usize>,
    left: Condvar,
}

/// A place in a `Room`, free again when this goes.
pub struct Seat<'a>(&'a Room);

impl Room {
    pub const fn of(seats: usize) -> Self {
        Self {
            free: Mutex::new(seats),
            left: Condvar::new(),
        }
    }

    /// Waits for a place.
    pub fn enter(&self) -> Seat<'_> {
        let free = self.free.lock().unwrap_or_else(|e| e.into_inner());
        let mut free = (self.left)
            .wait_while(free, |n| *n == 0)
            .unwrap_or_else(|e| e.into_inner());
        *free -= 1;
        Seat(self)
    }
}

impl Drop for Seat<'_> {
    fn drop(&mut self) {
        *self.0.free.lock().unwrap_or_else(|e| e.into_inner()) += 1;
        self.0.left.notify_one();
    }
}

/// What is under way now, by name, so that two who want the same do not both ask for it.
pub struct Turns {
    now: Mutex<BTreeSet<String>>,
    done: Condvar,
}

/// The only one at work on this name, until it goes.
pub struct Turn<'a>(&'a Turns, String);

impl Turns {
    pub const fn new() -> Self {
        Self {
            now: Mutex::new(BTreeSet::new()),
            done: Condvar::new(),
        }
    }

    /// Waits until nobody else is at work on it.
    pub fn of(&self, name: &str) -> Turn<'_> {
        let now = self.now.lock().unwrap_or_else(|e| e.into_inner());
        let mut now = (self.done)
            .wait_while(now, |all| all.contains(name))
            .unwrap_or_else(|e| e.into_inner());
        now.insert(name.into());
        Turn(self, name.into())
    }
}

impl Drop for Turn<'_> {
    fn drop(&mut self) {
        (self.0.now.lock())
            .unwrap_or_else(|e| e.into_inner())
            .remove(&self.1);
        self.0.done.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        sync::{
            Arc, Barrier,
            atomic::{AtomicUsize, Ordering::SeqCst},
            mpsc::channel,
        },
        thread,
        time::Duration,
    };

    /// Whether one more command gets an answer while this many wait, as they do for Claude.
    fn answers(runtime: &Runtime, waiting: usize) -> bool {
        let (all_wait, go_on) = (
            Arc::new(Barrier::new(waiting + 1)),
            Arc::new(Barrier::new(waiting + 1)),
        );
        for _ in 0..waiting {
            let (all_wait, go_on) = (all_wait.clone(), go_on.clone());
            runtime.spawn(async move {
                all_wait.wait();
                go_on.wait();
            });
        }
        all_wait.wait();
        let (say, hear) = channel();
        runtime.spawn(async move { say.send(()) });
        let heard = hear.recv_timeout(Duration::from_millis(500)).is_ok();
        go_on.wait();
        heard
    }

    #[test]
    fn a_command_gets_an_answer_while_many_others_wait() {
        assert!(answers(&threads().unwrap(), 40));
        // This is what happened with a thread for each of eight processors.
        let few = Builder::new_multi_thread().worker_threads(8).build();
        assert!(!answers(&few.unwrap(), 8));
    }

    #[test]
    fn the_same_is_done_by_one_at_a_time_and_something_else_meanwhile() {
        let (turns, now, most) = (Turns::new(), AtomicUsize::new(0), AtomicUsize::new(0));
        let first = turns.of("other");
        thread::scope(|t| {
            for _ in 0..8 {
                t.spawn(|| {
                    let _turn = turns.of("same");
                    most.fetch_max(now.fetch_add(1, SeqCst) + 1, SeqCst);
                    thread::sleep(Duration::from_millis(2));
                    now.fetch_sub(1, SeqCst);
                });
            }
        });
        assert_eq!(most.into_inner(), 1);
        drop(first);
        drop(turns.of("other"));
    }

    #[test]
    fn a_room_never_holds_more_than_its_seats_and_everyone_gets_a_turn() {
        let room = Room::of(3);
        let (now, most, done) = (
            AtomicUsize::new(0),
            AtomicUsize::new(0),
            AtomicUsize::new(0),
        );
        thread::scope(|t| {
            for _ in 0..20 {
                t.spawn(|| {
                    let _seat = room.enter();
                    most.fetch_max(now.fetch_add(1, SeqCst) + 1, SeqCst);
                    thread::sleep(Duration::from_millis(2));
                    now.fetch_sub(1, SeqCst);
                    done.fetch_add(1, SeqCst);
                });
            }
        });
        assert!(most.into_inner() <= 3);
        assert_eq!(done.into_inner(), 20);
    }
}
