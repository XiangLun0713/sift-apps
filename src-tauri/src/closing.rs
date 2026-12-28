//! Closing the window only hides it, so the count in the menu bar goes on. In full screen it has to leave full screen
//! first: macOS keeps the desktop of a full-screen window that is hidden, and all you see is black.

#[cfg_attr(not(target_os = "macos"), path = "linux/closing.rs")]
mod mac;

use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use tauri::{AppHandle, Manager, Window};

/// Whether the window was closed and is still on its way out of full screen.
#[derive(Default)]
pub struct Closing(AtomicBool);

#[derive(Debug, PartialEq)]
enum Next {
    Hide,
    LeaveFullScreen,
    Wait,
}

impl Closing {
    fn close(&self, full: bool) -> Next {
        // Tauri says that it is no longer in full screen as soon as it starts to leave.
        if self.0.load(SeqCst) {
            return Next::Wait;
        }
        self.0.store(full, SeqCst);
        if full {
            Next::LeaveFullScreen
        } else {
            Next::Hide
        }
    }

    /// Whether to hide the window now. Not when you left full screen yourself.
    fn left(&self) -> bool {
        self.0.swap(false, SeqCst)
    }

    /// You want to see Sift again before it was gone.
    pub fn stay(&self) {
        self.0.store(false, SeqCst);
    }
}

pub fn close(window: &Window) {
    // The windows of the pet and the terminal are never in full screen, and must not wait for this one.
    if window.label() != "main" {
        let _ = window.hide();
        return;
    }
    let closing = window.state::<Closing>();
    match closing.close(window.is_fullscreen().unwrap_or(false)) {
        Next::Hide => drop(window.hide()),
        Next::LeaveFullScreen => drop(window.set_fullscreen(false)),
        Next::Wait => {}
    }
}

/// Hides the window once it has left full screen to close. Call it on the main thread, once.
pub fn watch(app: &AppHandle) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let its = window.clone();
    mac::on_left(&window, move || {
        if its.state::<Closing>().left() {
            let _ = its.hide();
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_ordinary_window_hides_at_once() {
        let closing = Closing::default();
        assert_eq!(closing.close(false), Next::Hide);
        assert_eq!(closing.close(false), Next::Hide);
    }

    #[test]
    fn full_screen_ends_before_the_window_hides() {
        let closing = Closing::default();
        assert_eq!(closing.close(true), Next::LeaveFullScreen);
        assert_eq!(closing.close(false), Next::Wait, "closed twice");
        assert!(closing.left());
        assert_eq!(closing.close(false), Next::Hide);
    }

    #[test]
    fn leaving_full_screen_yourself_hides_nothing() {
        assert!(!Closing::default().left());
    }

    #[test]
    fn opening_sift_while_it_closes_keeps_it_open() {
        let closing = Closing::default();
        closing.close(true);
        closing.stay();
        assert!(!closing.left());
    }
}
