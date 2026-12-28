//! Reads in the background whatever has no answer yet, a few at a time.

use super::{key, name, read};
use crate::store::Store;
use serde_json::Value;
use std::{
    collections::HashMap,
    sync::{
        Mutex,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

const AT_ONCE: usize = 4;

#[derive(Default)]
pub struct Reader {
    busy: AtomicBool,
    pub left: AtomicUsize,
    /// How often a diff failed, and when to try it again. Kept in memory, so a restart tries afresh.
    failed: Mutex<HashMap<String, (u32, Instant)>>,
}

impl Reader {
    pub(super) fn may_try(&self, key: &str) -> bool {
        self.failed
            .lock()
            .unwrap()
            .get(key)
            .is_none_or(|(_, again)| Instant::now() >= *again)
    }

    pub(super) fn note_failure(&self, key: String) {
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
        may: impl Fn(&Value) -> bool + Sync,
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
                        // A round can take minutes, and your settings can change meanwhile.
                        if !may(pr) {
                            self.left.fetch_sub(1, Ordering::SeqCst);
                            continue;
                        }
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

    #[test]
    fn a_failure_waits_before_it_is_tried_again() {
        let r = Reader::default();
        assert!(r.may_try("k"));
        r.note_failure("k".into());
        assert!(!r.may_try("k"));
    }
}
