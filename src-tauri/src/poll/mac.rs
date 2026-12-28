//! What macOS alone can say: the time zone, and whether the window is in sight.

use block2::RcBlock;
use objc2::{
    MainThreadMarker,
    rc::{Retained, autoreleasepool},
};
use objc2_app_kit::{
    NSWindow, NSWindowDidChangeOcclusionStateNotification, NSWindowOcclusionState,
};
use objc2_foundation::{NSDate, NSNotificationCenter, NSOperationQueue, NSTimeZone};
use tauri::WebviewWindow;

/// The seconds that this Mac's time is ahead of UTC, at any moment.
pub fn zone() -> impl Fn(u64) -> i64 {
    // Without this it stays the one that Sift started in.
    NSTimeZone::resetSystemTimeZone();
    let zone = NSTimeZone::localTimeZone();
    // Asked hundreds of times on a thread that never ends, so what macOS leaves behind is cleared each time.
    move |at| {
        autoreleasepool(|_| {
            let at = NSDate::dateWithTimeIntervalSince1970(at as f64);
            zone.secondsFromGMTForDate(&at) as i64
        })
    }
}

/// Says now, and at each change, whether any part of the window can be seen. It cannot when it is closed, behind other
/// windows or on another desktop. Call it on the main thread, once.
pub fn watch(window: &WebviewWindow, tell: impl Fn(bool) + 'static) -> tauri::Result<()> {
    let window = window.ns_window()?;
    // SAFETY: Tauri gives the NSWindow of a window that is still there, and this keeps it for as long as Sift runs.
    let kept = MainThreadMarker::new()
        .and_then(|_| unsafe { Retained::retain(window.cast::<NSWindow>()) });
    let Some(window) = kept else {
        return Ok(());
    };
    let its = window.clone();
    let look = move || {
        tell(
            its.occlusionState()
                .contains(NSWindowOcclusionState::Visible),
        )
    };
    look();
    let block = RcBlock::new(move |_| look());
    // SAFETY: the name is set before the app starts, and the block runs on the main queue, where it was made. It is
    // never taken away, because the window stays for as long as Sift runs.
    unsafe {
        NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(
            Some(NSWindowDidChangeOcclusionStateNotification),
            Some(&window),
            Some(&NSOperationQueue::mainQueue()),
            &block,
        );
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_zone_is_that_of_this_mac() {
        // Two zones never lie further apart than this.
        for at in [0, 1_767_571_200, 1_782_864_000] {
            assert!(zone()(at).abs() <= 14 * 3600);
        }
        let said = std::process::Command::new("/bin/date")
            .args(["-r", "1782864000", "+%z"])
            .output()
            .unwrap();
        let said = String::from_utf8(said.stdout).unwrap();
        let n: i64 = said.trim().parse().unwrap();
        assert_eq!(zone()(1_782_864_000), (n / 100 * 60 + n % 100) * 60);
    }
}
