//! What Tauri leaves out: the menu of the icon in the Dock, and whether a line was picked with its key.

use block2::RcBlock;
use muda::{ContextMenu, Menu, MenuItem, PredefinedMenuItem};
use objc2::{
    MainThreadMarker, ffi,
    runtime::{AnyObject, Imp, Sel},
    sel,
};
use objc2_app_kit::{NSApplication, NSEventModifierFlags, NSEventType};
use objc2_foundation::NSTimer;
use std::{
    cell::RefCell,
    ptr::{NonNull, null_mut},
    sync::Once,
};

thread_local! {
    /// Kept for as long as the Dock may ask for it. Only the main thread has one.
    static DOCK: RefCell<Option<Menu>> = const { RefCell::new(None) };
}

/// Whether the key of a line was held, or none when it was picked in the menu. There ⏎ picks too, which has no ⌘.
pub fn key_held() -> Option<bool> {
    let event = NSApplication::sharedApplication(MainThreadMarker::new()?).currentEvent()?;
    let own = event.r#type() == NSEventType::KeyDown
        && event
            .modifierFlags()
            .contains(NSEventModifierFlags::Command);
    own.then(|| event.isARepeat())
}

/// Runs this on the main thread, once the loop of Tauri has let go. It holds a lock for as long as it runs something, and
/// a menu stays open for as long as you look at it. A link or another window would then wait for that lock for ever.
pub fn alone(f: impl Fn() + 'static) {
    let block = RcBlock::new(move |_: NonNull<NSTimer>| f());
    // SAFETY: The timer is made on the main thread, and so the block stays there.
    unsafe { NSTimer::scheduledTimerWithTimeInterval_repeats_block(0.0, false, &block) };
}

/// The PRs that wait, by what a pick is called and by their title. macOS adds its own lines below.
pub fn in_the_dock(waiting: Vec<(String, String)>) {
    let Some(main) = MainThreadMarker::new() else {
        return;
    };
    let menu = Menu::new();
    for (id, name) in &waiting {
        let _ = menu.append(&MenuItem::with_id(id, name, true, None));
    }
    if !waiting.is_empty() {
        let _ = menu.append(&PredefinedMenuItem::separator());
    }
    let _ = menu.append(&MenuItem::with_id("check", "Check now", true, None));
    DOCK.set(Some(menu));
    static ONCE: Once = Once::new();
    ONCE.call_once(|| answer(main));
}

extern "C-unwind" fn dock_menu(_: &AnyObject, _: Sel, _: *mut AnyObject) -> *mut AnyObject {
    DOCK.with_borrow(|m| m.as_ref().map_or(null_mut(), |m| m.ns_menu().cast()))
}

/// The Dock asks the delegate of the app, which is Tauri's and has no answer. This gives it one.
fn answer(main: MainThreadMarker) {
    let Some(delegate) = NSApplication::sharedApplication(main).delegate() else {
        return;
    };
    let class = AsRef::<AnyObject>::as_ref(&*delegate).class();
    // SAFETY: The class is there for as long as the app runs, and `dock_menu` takes and gives what `@@:@` says: an object
    // for itself, a selector and an object. The menu it gives stays in `DOCK`.
    unsafe {
        let given: Imp = std::mem::transmute(
            dock_menu as extern "C-unwind" fn(&AnyObject, Sel, *mut AnyObject) -> *mut AnyObject,
        );
        ffi::class_addMethod(
            std::ptr::from_ref(class).cast_mut(),
            sel!(applicationDockMenu:),
            given,
            c"@@:@".as_ptr(),
        );
    }
}
