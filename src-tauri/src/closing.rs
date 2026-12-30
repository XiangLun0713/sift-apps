//! Closing the window only hides it, so the count in the menu bar goes on. In full screen it has to leave full screen
//! first: macOS keeps the desktop of a full-screen window that is hidden, and all you see is black. When Sift opens
//! again, also after a restart, it is in full screen if it was when you last saw it.

#[cfg_attr(not(target_os = "macos"), path = "linux/closing.rs")]
mod mac;

use crate::store::Store;
use std::sync::{Mutex, MutexGuard};
use tauri::{AppHandle, Manager, WebviewWindow, Window};

/// Where it is kept whether the window was in full screen.
const FULL: &str = "full-screen";

/// What happens to the window once it has left full screen.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
enum Then {
    /// You left full screen yourself.
    #[default]
    Stay,
    /// It was closed.
    Hide,
    /// It was closed, and you want to see it again before it was gone.
    Return,
    /// Sift quits. What macOS does to its window then is not your choice.
    Quit,
}

#[derive(Debug, Default)]
struct Now {
    /// Whether it is in full screen, or opens in it the next time.
    full: bool,
    then: Then,
}

#[derive(Default)]
pub struct Closing(Mutex<Now>);

#[derive(Debug, PartialEq)]
enum Next {
    Hide,
    LeaveFullScreen,
    Wait,
}

impl Closing {
    fn now(&self) -> MutexGuard<'_, Now> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn close(&self, full: bool) -> Next {
        let mut now = self.now();
        // Tauri says that it is no longer in full screen as soon as it starts to leave.
        if now.then != Then::Stay {
            now.then = Then::Hide;
            return Next::Wait;
        }
        now.full = full;
        if full {
            now.then = Then::Hide;
            Next::LeaveFullScreen
        } else {
            Next::Hide
        }
    }

    fn entered(&self) {
        self.now().full = true;
    }

    /// What to do now that it is an ordinary window.
    fn left(&self) -> Then {
        let mut now = self.now();
        let then = now.then;
        match then {
            Then::Stay => now.full = false,
            Then::Quit => {}
            Then::Hide | Then::Return => now.then = Then::Stay,
        }
        then
    }

    /// You want to see Sift. Whether it goes to full screen for that, when it was `hidden`.
    fn show(&self, hidden: bool) -> bool {
        let mut now = self.now();
        if now.then == Then::Hide {
            now.then = Then::Return;
        }
        hidden && now.full
    }
}

/// Keeps it at once, because a crash asks nobody.
fn keep(app: &AppHandle) {
    let full = app.state::<Closing>().now().full;
    let _ = app.state::<Store>().put(FULL, &full.to_string());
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
    keep(window.app_handle());
}

/// Brings the window to the front, the way it was.
pub fn show(window: &WebviewWindow) {
    let hidden = !window.is_visible().unwrap_or(true);
    let full = window.state::<Closing>().show(hidden);
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
    if full {
        let _ = window.set_fullscreen(true);
    }
}

/// Sift quits, so what happens to its window from now on is not remembered.
pub fn quit(app: &AppHandle) {
    app.state::<Closing>().now().then = Then::Quit;
}

/// Remembers when the window enters or leaves full screen, and hides it once it has left to close. Call it on the main
/// thread, once, before the window shows.
pub fn watch(app: &AppHandle) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let was = app.state::<Store>().get(FULL).is_some_and(|v| v == "true");
    app.state::<Closing>().now().full = was;
    let its = window.clone();
    mac::on_full_screen(&window, move |full| {
        let closing = its.state::<Closing>();
        if full {
            closing.entered();
        } else {
            match closing.left() {
                Then::Hide => drop(its.hide()),
                Then::Return => drop(its.set_fullscreen(true)),
                Then::Stay | Then::Quit => {}
            }
        }
        keep(its.app_handle());
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_ordinary_window_hides_at_once_and_opens_as_one() {
        let closing = Closing::default();
        assert_eq!(closing.close(false), Next::Hide);
        assert!(!closing.show(true));
        assert_eq!(closing.close(false), Next::Hide);
    }

    #[test]
    fn full_screen_ends_before_the_window_hides_and_is_back_when_it_opens() {
        let closing = Closing::default();
        closing.entered();
        assert_eq!(closing.close(true), Next::LeaveFullScreen);
        assert_eq!(closing.close(false), Next::Wait, "closed twice");
        assert_eq!(closing.left(), Then::Hide);
        assert!(closing.show(true));
        assert!(!closing.show(false), "it shows already");
    }

    #[test]
    fn leaving_full_screen_yourself_hides_nothing_and_is_remembered() {
        let closing = Closing::default();
        closing.entered();
        assert_eq!(closing.left(), Then::Stay);
        assert_eq!(closing.close(false), Next::Hide);
        assert!(!closing.show(true));
    }

    #[test]
    fn opening_sift_while_it_closes_brings_full_screen_back() {
        let closing = Closing::default();
        closing.close(true);
        assert!(!closing.show(false), "it is still leaving");
        assert_eq!(closing.left(), Then::Return);
        closing.entered();
        assert_eq!(closing.close(true), Next::LeaveFullScreen);
        // Opened and closed again before it was gone.
        closing.show(false);
        assert_eq!(closing.close(false), Next::Wait);
        assert_eq!(closing.left(), Then::Hide);
    }

    #[test]
    fn quitting_in_full_screen_keeps_it_for_the_next_start() {
        let closing = Closing::default();
        closing.entered();
        closing.now().then = Then::Quit;
        assert_eq!(closing.left(), Then::Quit);
        assert!(closing.now().full);
    }
}
