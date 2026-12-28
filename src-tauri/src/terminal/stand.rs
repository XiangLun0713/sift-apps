//! Puts the page of the terminal in Sift's window. It belongs to a window of its own that never shows, so Tauri still
//! knows it by the name of that window, and every check by name holds. Everything here runs on the main thread.

use super::{At, WINDOW, serve};
use objc2::rc::Retained;
use objc2_app_kit::{NSAutoresizingMaskOptions, NSView, NSWindow};
use objc2_foundation::{NSPoint, NSRect, NSSize};
use std::{cell::RefCell, sync::mpsc};
use tauri::{AppHandle, Error, Manager, Result, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

/// Far outside of the window. Hiding the view instead would hand its keyboard to the main page, where a letter of a
/// command could be a key of Sift.
const AWAY: f64 = -30_000.0;

thread_local! {
    /// Where the page came from. It has to be there again before its window closes.
    static HOME: RefCell<Option<Retained<NSView>>> = const { RefCell::new(None) };
}

fn on_main<T: Send + 'static>(
    app: &AppHandle,
    work: impl FnOnce(&AppHandle) -> Result<T> + Send + 'static,
) -> Result<T> {
    let (tx, rx) = mpsc::channel();
    let handle = app.clone();
    app.run_on_main_thread(move || drop(tx.send(work(&handle))))?;
    rx.recv().map_err(|_| Error::WindowNotFound)?
}

fn window(app: &AppHandle, label: &str) -> Result<WebviewWindow> {
    app.get_webview_window(label).ok_or(Error::WindowNotFound)
}

/// The view of a page, and the window it was made in.
fn native(window: &WebviewWindow) -> Result<(Retained<NSView>, Retained<NSWindow>)> {
    let (tx, rx) = mpsc::channel();
    // As numbers, because Rust lets no view go through a channel. On the main thread this runs at once.
    window.with_webview(move |page| {
        let _ = tx.send((page.inner() as usize, page.ns_window() as usize));
    })?;
    let (view, own) = rx.recv().map_err(|_| Error::WindowNotFound)?;
    // SAFETY: both live as long as the window does, and nothing on this thread has run since.
    let both = unsafe {
        (
            Retained::retain(view as *mut NSView),
            Retained::retain(own as *mut NSWindow),
        )
    };
    match both {
        (Some(view), Some(own)) => Ok((view, own)),
        _ => Err(Error::WindowNotFound),
    }
}

pub fn open(app: &AppHandle) -> Result<()> {
    let address = serve::ADDRESS.parse().expect("the address is right");
    WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::CustomProtocol(address))
        .title("Sift's terminal")
        .decorations(false)
        .shadow(false)
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .on_navigation(serve::stays)
        .build()?;
    on_main(app, |app| {
        let (page, _) = native(&window(app, WINDOW)?)?;
        let (_, main) = native(&window(app, "main")?)?;
        let into = main.contentView().ok_or(Error::WindowNotFound)?;
        // SAFETY: only read, on the main thread.
        HOME.set(unsafe { page.superview() });
        into.addSubview(&page);
        // Keeps to the top left when the window changes its size, until the main page says where it goes.
        page.setAutoresizingMask(if into.isFlipped() {
            NSAutoresizingMaskOptions::ViewNotSizable
        } else {
            NSAutoresizingMaskOptions::ViewMinYMargin
        });
        put(&page, &into, None);
        Ok(())
    })
}

/// Without a place it goes out of sight and keeps its size, so the shell does not break its lines anew.
fn put(page: &NSView, into: &NSView, at: Option<At>) {
    let frame = match at {
        Some(at) => {
            let y = if into.isFlipped() {
                at.y
            } else {
                into.bounds().size.height - at.y - at.height
            };
            NSRect::new(NSPoint::new(at.x, y), NSSize::new(at.width, at.height))
        }
        None => NSRect::new(NSPoint::new(AWAY, 0.0), page.frame().size),
    };
    page.setFrame(frame);
}

pub fn place(app: &AppHandle, at: Option<At>) -> Result<()> {
    on_main(app, move |app| {
        let (page, _) = native(&window(app, WINDOW)?)?;
        let (_, main) = native(&window(app, "main")?)?;
        let into = main.contentView().ok_or(Error::WindowNotFound)?;
        put(&page, &into, at);
        Ok(())
    })
}

/// Whether what you type goes to the terminal.
pub fn has_keys(app: &AppHandle) -> Result<bool> {
    on_main(app, |app| {
        let (page, _) = native(&window(app, WINDOW)?)?;
        let (_, main) = native(&window(app, "main")?)?;
        let first = main.firstResponder();
        let view = first.and_then(|r| r.downcast::<NSView>().ok());
        Ok(view.is_some_and(|v| v.isDescendantOf(&page)))
    })
}

pub fn give_keys(app: &AppHandle, label: &'static str) -> Result<()> {
    on_main(app, move |app| {
        let (view, _) = native(&window(app, label)?)?;
        let (_, main) = native(&window(app, "main")?)?;
        main.makeFirstResponder(Some(&view));
        Ok(())
    })
}

pub fn close(app: &AppHandle) -> Result<()> {
    on_main(app, |app| {
        let terminal = window(app, WINDOW)?;
        let (page, _) = native(&terminal)?;
        match HOME.take() {
            Some(home) => home.addSubview(&page),
            None => page.removeFromSuperview(),
        }
        // Closing only hides a window here.
        terminal.destroy()
    })
}
