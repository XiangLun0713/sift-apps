//! While you have a PR in front of you to decide on, an alert goes to Notification Centre without a banner or a sound.
//! macOS asks only while Sift is the app you are in, so in any other app the alerts are as they were.

use crate::feature;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use tauri::WebviewWindow;

feature![set_reviewing, close_window];

static REVIEWING: AtomicBool = AtomicBool::new(false);

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn reviewing() -> bool {
    REVIEWING.load(SeqCst)
}

/// Only the interface knows which PR is open and whether you have decided on it.
#[tauri::command(async)]
fn set_reviewing(on: bool) {
    REVIEWING.store(on, SeqCst);
}

/// The same as the red button, which only hides the window.
#[tauri::command(async)]
fn close_window(window: WebviewWindow) -> Result<(), String> {
    window.close().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn alerts_are_quiet_only_during_a_review() {
        assert!(!reviewing());
        set_reviewing(true);
        assert!(reviewing());
        set_reviewing(false);
        assert!(!reviewing());
    }
}
