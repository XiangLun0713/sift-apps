//! What macOS knows about the apps that open web links.

use block2::RcBlock;
use objc2::rc::Retained;
use objc2_app_kit::NSWorkspace;
use objc2_foundation::{NSBundle, NSError, NSString, NSURL};
use std::{sync::mpsc, time::Duration};

pub type App = Retained<NSURL>;

/// The app that macOS gives a link like this.
pub fn owner(scheme: &str) -> Option<String> {
    let link = NSURL::URLWithString(&NSString::from_str(&format!("{scheme}://example.com")))?;
    let app = NSWorkspace::sharedWorkspace().URLForApplicationToOpenURL(&link)?;
    Some(
        NSBundle::bundleWithURL(&app)?
            .bundleIdentifier()?
            .to_string(),
    )
}

/// Sift itself.
pub fn sift() -> App {
    NSBundle::mainBundle().bundleURL()
}

/// macOS asks you first, so this waits for your answer.
pub fn give(app: &App, scheme: &str) -> Result<(), String> {
    let (tell, answer) = mpsc::channel();
    let done = RcBlock::new(move |e: *mut NSError| {
        let _ = tell.send(e.is_null());
    });
    NSWorkspace::sharedWorkspace()
        .setDefaultApplicationAtURL_toOpenURLsWithScheme_completionHandler(
            app,
            &NSString::from_str(scheme),
            Some(&done),
        );
    match answer.recv_timeout(Duration::from_secs(120)) {
        Ok(true) => Ok(()),
        _ => Err("macOS did not change it. Try again and choose the new one when it asks.".into()),
    }
}

/// The app with this name, when you have it.
pub fn place(id: &str) -> Option<App> {
    NSWorkspace::sharedWorkspace().URLForApplicationWithBundleIdentifier(&NSString::from_str(id))
}
