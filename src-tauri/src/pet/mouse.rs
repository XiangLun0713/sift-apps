//! Whether you used the mouse. macOS counts that for everyone who asks and wants no permission for it, because it says
//! only how often, and never where or in which app.

use objc2_app_kit::NSEvent;
use std::{
    sync::atomic::{AtomicU32, Ordering},
    thread,
    time::{Duration, Instant},
};

#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C-unwind" {
    /// How often something happened since you signed in.
    fn CGEventSourceCounterForEventType(state: i32, event: u32) -> u32;
}

const LEFT_DOWN: u32 = 1;
/// The left button down and up, the right one down, and moves without and with a button.
const USES: [u32; 5] = [LEFT_DOWN, 2, 3, 5, 6];
/// Soon enough to be ready before you press.
const EVERY: Duration = Duration::from_millis(30);
/// A pointer can also be moved without the mouse, and then this finds it.
const LONGEST: Duration = Duration::from_secs(5);

/// The counts at the last look, so that nothing is missed between two of them.
static USED: AtomicU32 = AtomicU32::new(0);
static PRESSED: AtomicU32 = AtomicU32::new(0);

fn count(event: u32) -> u32 {
    // SAFETY: it takes two numbers and gives one. The first stands for all of this session.
    unsafe { CGEventSourceCounterForEventType(0, event) }
}
fn used() -> u32 {
    USES.into_iter().map(count).fold(0, u32::wrapping_add)
}

/// Comes back once the mouse was used since the last look, or after some seconds.
pub fn wait() {
    until(|| used() != USED.load(Ordering::Relaxed), LONGEST);
}
fn until(done: impl Fn() -> bool, longest: Duration) {
    let from = Instant::now();
    while !done() && from.elapsed() < longest {
        thread::sleep(EVERY);
    }
}

/// Whether a button is down in any app, or the left one was since the last look, which can be too long ago to see a
/// short press.
pub fn pressed() -> bool {
    USED.store(used(), Ordering::Relaxed);
    let presses = count(LEFT_DOWN);
    PRESSED.swap(presses, Ordering::Relaxed) != presses || NSEvent::pressedMouseButtons() != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_waits_until_something_happened_but_not_for_ever() {
        let from = Instant::now();
        until(|| true, LONGEST);
        assert!(from.elapsed() < EVERY);
        until(|| false, EVERY * 3);
        assert!(from.elapsed() >= EVERY * 3);
        assert!(from.elapsed() < LONGEST);
    }
}
