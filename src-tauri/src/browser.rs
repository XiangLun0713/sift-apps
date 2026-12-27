//! Which app opens web links. You can let Sift take them, so that a PR link in any app opens here.
//! It then passes everything else on to the browser you had. Off until you turn it on.

use crate::{app::log, feature};
use block2::RcBlock;
use objc2::rc::Retained;
use objc2_app_kit::NSWorkspace;
use objc2_foundation::{NSBundle, NSError, NSString, NSURL};
use std::{fs, path::PathBuf, process::Command, sync::mpsc, time::Duration};
use tauri::{AppHandle, Manager};

feature![takes_links, take_links];

/// Always there, for when the browser you had is gone.
const SAFARI: &str = "com.apple.Safari";

/// macOS can give Sift one of these and not the other.
const KINDS: [&str; 2] = ["http", "https"];

/// The app that macOS gives a link like this.
fn owner(scheme: &str) -> Option<String> {
    let link = NSURL::URLWithString(&NSString::from_str(&format!("{scheme}://example.com")))?;
    let app = NSWorkspace::sharedWorkspace().URLForApplicationToOpenURL(&link)?;
    Some(
        NSBundle::bundleWithURL(&app)?
            .bundleIdentifier()?
            .to_string(),
    )
}

fn me(app: &AppHandle) -> &str {
    &app.config().identifier
}

fn has(app: &AppHandle, kind: &str) -> bool {
    owner(kind).as_deref() == Some(me(app))
}

fn file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("browser"))
}

/// The browser you had before Sift took the links.
fn before(app: &AppHandle) -> Option<String> {
    let kept = fs::read_to_string(file(app).ok()?).ok()?;
    Some(kept.trim().to_owned())
}

/// The app for a page: the one macOS has for it now, else the browser you had. Never Sift, or the link would come back.
fn target(now: Option<String>, before: Option<String>, me: &str) -> String {
    let mut known = [now, before].into_iter().flatten();
    known
        .find(|id| !id.is_empty() && id != me)
        .unwrap_or_else(|| SAFARI.into())
}

fn run(args: &[&str]) -> bool {
    let done = Command::new("/usr/bin/open").args(args).status();
    done.is_ok_and(|s| s.success())
}

/// Opens a page in your browser. The app is always named, so that no link can go round between macOS and Sift.
pub fn open(app: &AppHandle, url: &str) -> Result<(), String> {
    let kind = KINDS
        .into_iter()
        .find(|k| url.starts_with(&format!("{k}://")))
        .ok_or("Only web links open")?;
    let to = target(owner(kind), before(app), me(app));
    (run(&["-b", &to, url]) || run(&["-b", SAFARI, url]))
        .then_some(())
        .ok_or_else(|| "The browser did not open".into())
}

/// macOS asks you first, so this waits for your answer.
fn give(app: &NSURL, scheme: &str) -> Result<(), String> {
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

fn place(id: &str) -> Option<Retained<NSURL>> {
    NSWorkspace::sharedWorkspace().URLForApplicationWithBundleIdentifier(&NSString::from_str(id))
}

/// One kind is enough: you must be able to turn that off too.
#[tauri::command(async)]
fn takes_links(app: AppHandle) -> bool {
    KINDS.iter().any(|kind| has(&app, kind))
}

#[tauri::command(async)]
fn take_links(app: AppHandle, on: bool) -> Result<(), String> {
    let to = if on {
        // Written down first: without it, a link that is not a PR would have nowhere to go.
        let mut now = KINDS.iter().rev().filter_map(|kind| owner(kind));
        if let Some(now) = now.find(|o| o != me(&app)) {
            fs::write(file(&app)?, now).map_err(|e| e.to_string())?;
        }
        NSBundle::mainBundle().bundleURL()
    } else {
        place(&target(None, before(&app), me(&app)))
            .or_else(|| place(SAFARI))
            .ok_or("Your browser was not found")?
    };
    log(&app, &format!("take over web links: {on}"));
    for kind in KINDS {
        // macOS mostly moves both at the first question, so look again before the second.
        if has(&app, kind) != on {
            give(&to, kind)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{SAFARI, target};

    const ME: &str = "app.sift";

    fn to(now: Option<&str>, before: Option<&str>) -> String {
        target(now.map(Into::into), before.map(Into::into), ME)
    }

    #[test]
    fn a_page_never_goes_to_sift_itself() {
        // Also when macOS gave Sift only one kind of link, and when the note of your browser is gone or wrong.
        for now in [None, Some(ME), Some("org.acme.browser")] {
            for before in [None, Some(""), Some(ME), Some("org.globex.browser")] {
                assert_ne!(to(now, before), ME, "{now:?} {before:?}");
            }
        }
    }

    #[test]
    fn a_page_opens_in_the_browser_you_use() {
        let (new, old) = (Some("org.acme.browser"), Some("org.globex.browser"));
        assert_eq!(to(new, old), "org.acme.browser");
        assert_eq!(to(Some(ME), old), "org.globex.browser");
        assert_eq!(to(Some(ME), None), SAFARI);
    }
}
