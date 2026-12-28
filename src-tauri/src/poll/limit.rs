//! What GitHub says when it was asked too often, and until when it does not want to be asked again.

use super::seconds;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering::SeqCst};

static UNTIL: AtomicU64 = AtomicU64::new(0);
/// How often in a row it did not say how long.
static UNSAID: AtomicU32 = AtomicU32::new(0);

/// In seconds since 1970. 0 when it said nothing.
pub fn until() -> u64 {
    UNTIL.load(SeqCst)
}

/// A new check finds out again.
pub fn forget() {
    UNTIL.store(0, SeqCst);
}

/// GitHub answered everything.
pub fn over() {
    UNSAID.store(0, SeqCst);
}

/// Takes in an answer that failed. `head` holds its headers.
pub fn note(head: &str, error: &str) {
    if !error.to_lowercase().contains("rate limit") {
        return;
    }
    let now = seconds();
    let until = told(head, now).unwrap_or_else(|| {
        // GitHub asks for a minute at least, and for longer each time.
        now + (60 << UNSAID.fetch_add(1, SeqCst).min(5))
    });
    UNTIL.fetch_max(until, SeqCst);
}

/// One header of an answer.
pub fn header<'a>(head: &'a str, name: &str) -> Option<&'a str> {
    let mut all = head.lines().filter_map(|l| l.split_once(':'));
    let (_, value) = all.find(|(k, _)| k.eq_ignore_ascii_case(name))?;
    Some(value.trim())
}

fn told(head: &str, now: u64) -> Option<u64> {
    let value = |name: &str| -> Option<u64> { header(head, name)?.parse().ok() };
    let until = match value("retry-after") {
        Some(wait) => now.saturating_add(wait),
        None if value("x-ratelimit-remaining") == Some(0) => value("x-ratelimit-reset")?,
        None => return None,
    };
    // Longer than a day is a mistake.
    (now..=now + 86_400).contains(&until).then_some(until)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waits_as_long_as_the_headers_say() {
        let head = |lines: &str| format!("HTTP/2.0 403 Forbidden\n{lines}\r");
        let now = 1_000_000;
        assert_eq!(told(&head("Retry-After: 90\r\nX: 1"), now), Some(now + 90));
        let spent = head("X-Ratelimit-Remaining: 0\r\nX-Ratelimit-Reset: 1000600");
        assert_eq!(told(&spent, now), Some(now + 600));
        let left = head("X-Ratelimit-Remaining: 12\r\nX-Ratelimit-Reset: 1000600");
        for none in [&left, "", &head("Retry-After: soon")] {
            assert_eq!(told(none, now), None);
        }
        assert_eq!(told(&head("Retry-After: 99999999999999999999"), now), None);
        assert_eq!(told(&head("Retry-After: 18446744073709551615"), now), None);
    }

    /// The only test that touches what all share.
    #[test]
    fn another_failure_does_not_count_and_silence_means_a_minute_then_two() {
        note("Retry-After: 90", "gh: Not Found (HTTP 404)");
        assert_eq!(until(), 0);
        let waits = |want: u64| {
            forget();
            let now = seconds();
            note("", "gh: You have exceeded a secondary rate limit");
            assert!((now + want..now + want + 5).contains(&until()), "{want}");
        };
        waits(60);
        waits(120);
        over();
        waits(60);
        forget();
        over();
        assert_eq!(until(), 0);
    }
}
