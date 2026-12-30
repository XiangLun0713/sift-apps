//! What macOS alone can say: when the window has entered or left full screen, with its animation done.

use block2::RcBlock;
use objc2_app_kit::{
    NSWindow, NSWindowDidEnterFullScreenNotification, NSWindowDidExitFullScreenNotification,
};
use objc2_foundation::{NSNotificationCenter, NSOperationQueue};
use std::rc::Rc;
use tauri::WebviewWindow;

/// Says true once the window is in full screen, and false once it has left it.
pub fn on_full_screen(window: &WebviewWindow, tell: impl Fn(bool) + 'static) -> tauri::Result<()> {
    let window = window.ns_window()?.cast::<NSWindow>();
    let tell = Rc::new(tell);
    // SAFETY: the names are set before the app starts.
    let names = unsafe {
        [
            (NSWindowDidEnterFullScreenNotification, true),
            (NSWindowDidExitFullScreenNotification, false),
        ]
    };
    for (name, full) in names {
        let tell = tell.clone();
        let block = RcBlock::new(move |_| tell(full));
        // SAFETY: Tauri gives the NSWindow of a window that is still there, and the block runs on the main queue, where
        // it was made. It is never taken away, because the window stays for as long as Sift runs.
        unsafe {
            NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(
                Some(name),
                window.as_ref().map(|w| w.as_ref()),
                Some(&NSOperationQueue::mainQueue()),
                &block,
            );
        }
    }
    Ok(())
}
