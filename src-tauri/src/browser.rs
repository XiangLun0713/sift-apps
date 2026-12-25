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

fn ours(app: &AppHandle) -> bool {
    owner("https").as_deref() == Some(me(app))
}

fn file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("browser"))
}

/// The browser you had before Sift took the links.
fn before(app: &AppHandle) -> String {
    let kept = file(app).ok().and_then(|f| fs::read_to_string(f).ok());
    kept.map(|k| k.trim().to_owned())
        .filter(|k| !k.is_empty() && k != me(app))
        .unwrap_or_else(|| SAFARI.into())
}

fn run(args: &[&str]) -> bool {
    let done = Command::new("/usr/bin/open").args(args).status();
    done.is_ok_and(|s| s.success())
}

/// Opens a page in your browser. When Sift takes the links, the browser is named, or the link would come back here.
pub fn open(app: &AppHandle, url: &str) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Only web links open".into());
    }
    let done = if ours(app) {
        run(&["-b", &before(app), url]) || run(&["-b", SAFARI, url])
    } else {
        run(&[url])
    };
    done.then_some(())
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

#[tauri::command(async)]
fn takes_links(app: AppHandle) -> bool {
    ours(&app)
}

#[tauri::command(async)]
fn take_links(app: AppHandle, on: bool) -> Result<(), String> {
    let to = if on {
        // Written down first: without it, a link that is not a PR would have nowhere to go.
        if let Some(now) = owner("https").filter(|o| o != me(&app)) {
            fs::write(file(&app)?, now).map_err(|e| e.to_string())?;
        }
        NSBundle::mainBundle().bundleURL()
    } else {
        (place(&before(&app)).or_else(|| place(SAFARI))).ok_or("Your browser was not found")?
    };
    log(&app, &format!("take over web links: {on}"));
    give(&to, "http")?;
    // macOS moves both together. This is for a version that does not.
    if ours(&app) != on {
        give(&to, "https")?;
    }
    Ok(())
}
