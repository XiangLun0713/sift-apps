//! What macOS alone can say: when the window has left full screen, with its animation done.

use block2::RcBlock;
use objc2_app_kit::{NSWindow, NSWindowDidExitFullScreenNotification};
use objc2_foundation::{NSNotificationCenter, NSOperationQueue};
use tauri::WebviewWindow;

pub fn on_left(window: &WebviewWindow, left: impl Fn() + 'static) -> tauri::Result<()> {
    let window = window.ns_window()?.cast::<NSWindow>();
    let block = RcBlock::new(move |_| left());
    // SAFETY: Tauri gives the NSWindow of a window that is still there. The name is set before the app starts, and the
    // block runs on the main queue, where it was made. It is never taken away, because the window stays for as long as
    // Sift runs.
    unsafe {
        NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(
            Some(NSWindowDidExitFullScreenNotification),
            window.as_ref().map(|w| w.as_ref()),
            Some(&NSOperationQueue::mainQueue()),
            &block,
        );
    }
    Ok(())
}
