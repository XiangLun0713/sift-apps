//! What macOS alone can do for the pet's windows: show them over an app in full screen, and say when a screen comes or
//! goes. Everything here runs on the main thread.

use block2::RcBlock;
use objc2::{
    ClassType, MainThreadMarker, Message, define_class, ffi, msg_send,
    rc::Retained,
    runtime::{AnyClass, NSObjectProtocol, ProtocolObject},
    sel,
};
use objc2_app_kit::{
    NSApplicationDidChangeScreenParametersNotification, NSEvent, NSEventType, NSPanel, NSWindow,
    NSWindowCollectionBehavior, NSWindowStyleMask, NSWorkspace,
    NSWorkspaceActiveSpaceDidChangeNotification, NSWorkspaceDidActivateApplicationNotification,
    NSWorkspaceDidWakeNotification,
};
use objc2_foundation::{NSNotificationCenter, NSOperationQueue};
use std::cell::{Cell, RefCell};
use tauri::WebviewWindow;

define_class!(
    /// macOS lets only a panel stand over the full-screen window of another app. This one has no fields of its own.
    #[unsafe(super(NSPanel))]
    #[thread_kind = objc2::MainThreadOnly]
    #[name = "SiftPetPanel"]
    struct PetPanel;

    impl PetPanel {
        #[unsafe(method(canBecomeKeyWindow))]
        fn can_become_key_window(&self) -> bool {
            false
        }

        #[unsafe(method(canBecomeMainWindow))]
        fn can_become_main_window(&self) -> bool {
            false
        }

        #[unsafe(method(sendEvent:))]
        fn send_event(&self, event: &NSEvent) {
            let kind = event.r#type();
            let kept = PUSH.with_borrow_mut(|push| match kind {
                NSEventType::LeftMouseDown => push.down(),
                NSEventType::LeftMouseUp => push.up(event.retain()),
                NSEventType::Pressure => push.pressed(event.stage()),
                _ => Next::Pass(None),
            });
            let Next::Pass(due) = kept else { return };
            if let Some(up) = due.map(|up| moved_to(&up, event).unwrap_or(up)) {
                // SAFETY: a panel has this method, and it takes one event and gives nothing back.
                let _: () = unsafe { msg_send![super(self), sendEvent: &*up] };
            }
            // SAFETY: the same.
            let _: () = unsafe { msg_send![super(self), sendEvent: event] };
        }
    }
);

/// Another program that looks at every press can let macOS say "released" while the trackpad is still pushed down. How
/// hard it is pushed still arrives then, so the release is kept until that ends. A mouse and a tap have no pressure.
struct Push<Up> {
    stage: isize,
    kept: Option<Up>,
}
#[derive(Debug, PartialEq)]
enum Next<Up> {
    Keep,
    /// Goes on as it came, after a release that was kept.
    Pass(Option<Up>),
}
impl<Up> Push<Up> {
    const fn new() -> Self {
        Self {
            stage: 0,
            kept: None,
        }
    }
    fn down(&mut self) -> Next<Up> {
        Next::Pass(self.kept.take())
    }
    fn up(&mut self, up: Up) -> Next<Up> {
        if self.stage == 0 {
            return Next::Pass(None);
        }
        self.kept = Some(up);
        Next::Keep
    }
    fn pressed(&mut self, stage: isize) -> Next<Up> {
        self.stage = stage;
        Next::Pass(if stage > 0 { None } else { self.kept.take() })
    }
}

/// The same release, where the pointer is now. Otherwise a press that left a button would still press it.
fn moved_to(up: &NSEvent, now: &NSEvent) -> Option<Retained<NSEvent>> {
    NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
        NSEventType::LeftMouseUp,
        now.locationInWindow(),
        now.modifierFlags(),
        now.timestamp(),
        up.windowNumber(),
        None,
        up.eventNumber(),
        up.clickCount(),
        0.0,
    )
}

type Watch = (
    Retained<NSNotificationCenter>,
    Retained<ProtocolObject<dyn NSObjectProtocol>>,
);
thread_local! {
    static PUSH: RefCell<Push<Retained<NSEvent>>> = const { RefCell::new(Push::new()) };
    static WATCHES: RefCell<Vec<Watch>> = const { RefCell::new(vec![]) };
    /// What Tauri's windows were before they became panels. They are all of one class.
    static BEFORE: Cell<Option<&'static AnyClass>> = const { Cell::new(None) };
}

/// Calls back for as long as the pet is out: `changed` when a screen comes, goes or changes, and after sleep, and
/// `went` when another app comes to the front or you go to another desktop.
pub fn watch(on: bool, changed: impl Fn() + Clone + 'static, went: impl Fn() + Clone + 'static) {
    WATCHES.with_borrow_mut(|watches| {
        if !on {
            for (center, token) in watches.drain(..) {
                // SAFETY: the token is what this same center gave out.
                unsafe { center.removeObserver((*token).as_ref()) };
            }
            return;
        }
        if !watches.is_empty() {
            return;
        }
        // SAFETY: these are names that AppKit sets before the app starts, and they never change.
        let (screens, woke, app, desktop) = unsafe {
            (
                NSApplicationDidChangeScreenParametersNotification,
                NSWorkspaceDidWakeNotification,
                NSWorkspaceDidActivateApplicationNotification,
                NSWorkspaceActiveSpaceDidChangeNotification,
            )
        };
        let workspace = NSWorkspace::sharedWorkspace().notificationCenter();
        for (center, name, is_screen) in [
            (NSNotificationCenter::defaultCenter(), screens, true),
            (workspace.clone(), woke, true),
            (workspace.clone(), app, false),
            (workspace, desktop, false),
        ] {
            let (changed, went) = (changed.clone(), went.clone());
            // It says which app that is, and nobody looks.
            let block = RcBlock::new(move |_| if is_screen { changed() } else { went() });
            // SAFETY: the block runs on the main queue, which is the thread it was made on.
            let token = unsafe {
                center.addObserverForName_object_queue_usingBlock(
                    Some(name),
                    None,
                    Some(&NSOperationQueue::mainQueue()),
                    &block,
                )
            };
            watches.push((center, token));
        }
    });
}

fn native(window: &WebviewWindow) -> tauri::Result<Option<Retained<NSWindow>>> {
    let window = window.ns_window()?;
    // SAFETY: Tauri gives the NSWindow of a window that is still there, and this keeps it while it is used.
    Ok(MainThreadMarker::new().and_then(|_| unsafe { Retained::retain(window.cast()) }))
}

/// # Safety
/// What the object is now must have all that the class expects, and room for its fields.
unsafe fn set_class(w: &NSWindow, class: &AnyClass) {
    // Not `AnyObject::set_class`, which insists on the same size. Tauri's windows are a little larger than a panel.
    let w: *const NSWindow = w;
    unsafe { ffi::object_setClass(w.cast_mut().cast(), class) };
}

/// Shows it on every desktop and over full-screen apps, without bringing Sift to the front.
pub fn show(window: &WebviewWindow) -> tauri::Result<()> {
    let Some(w) = native(window)? else {
        return Ok(());
    };
    let was = w.class();
    // A Mac where a panel needs more room keeps the plain window, which shows everywhere but over full-screen apps.
    if PetPanel::class().instance_size() <= was.instance_size() {
        // SAFETY: the panel has no fields and fits in the room of the window, and a panel can do all that a window can.
        // Only its class changes, before it is seen, and `give_back` undoes it before the window is taken apart.
        unsafe { set_class(&w, PetPanel::class()) };
        BEFORE.set(Some(was));
        w.setStyleMask(w.styleMask() | NSWindowStyleMask::NonactivatingPanel);
        // Pressing the pet leaves the app you are in at the front. A window that became a panel late has to say so
        // itself, and Apple has no public call for that. On a Mac without this one, a press brings Sift to the front.
        let stay_back = sel!(_setPreventsActivation:);
        if w.respondsToSelector(stay_back) {
            // SAFETY: it is there, and it takes one BOOL and gives nothing back.
            unsafe {
                let _: () = msg_send![&w, _setPreventsActivation: true];
            }
        }
    }
    w.setHidesOnDeactivate(false);
    w.setCollectionBehavior(
        NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::FullScreenAuxiliary
            // Mission Control leaves it where it is, and ⌘` passes it by.
            | NSWindowCollectionBehavior::Stationary
            | NSWindowCollectionBehavior::IgnoresCycle,
    );
    w.orderFrontRegardless();
    Ok(())
}

/// Makes it the window again that Tauri made, so that Tauri can take it apart.
pub fn give_back(window: &WebviewWindow) {
    let Ok(Some(w)) = native(window) else {
        return;
    };
    if let (true, Some(before)) = (w.class() == PetPanel::class(), BEFORE.get()) {
        w.orderOut(None);
        // SAFETY: this is the class that it was made with.
        unsafe { set_class(&w, before) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_release_waits_until_the_trackpad_is_let_go() {
        let mut push = Push::new();
        push.pressed(1);
        assert_eq!(push.down(), Next::Pass(None));
        assert_eq!(push.up("up"), Next::Keep);
        // Harder and softer, but still down.
        assert_eq!(push.pressed(2), Next::Pass(None));
        assert_eq!(push.pressed(1), Next::Pass(None));
        assert_eq!(push.pressed(0), Next::Pass(Some("up")));
        assert_eq!(push.pressed(0), Next::Pass(None));
    }

    #[test]
    fn any_other_release_goes_on_at_once() {
        let mut push = Push::new();
        // A mouse or a tap.
        push.down();
        assert_eq!(push.up("tap"), Next::Pass(None));
        // A push that nobody cut short.
        push.pressed(1);
        push.down();
        push.pressed(0);
        assert_eq!(push.up("push"), Next::Pass(None));
    }

    #[test]
    fn a_kept_release_comes_before_the_next_press() {
        let mut push = Push::new();
        push.pressed(1);
        push.down();
        push.up("first");
        assert_eq!(push.down(), Next::Pass(Some("first")));
    }
}
