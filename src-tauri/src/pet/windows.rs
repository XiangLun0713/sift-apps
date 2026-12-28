//! Keeps one window of the pet on each screen. Everything here runs on the main thread, one after the other, so a
//! screen that comes while the pet goes home can't leave a window behind.

use super::{
    Now, over,
    screens::{Area, Screen, WINDOWS, wanted},
};
use std::sync::mpsc;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};

/// Makes the windows fit the screens and what the main window asked for, and says whether that worked.
pub fn settle(app: &AppHandle) -> Result<(), String> {
    let (tx, rx) = mpsc::channel();
    let handle = app.clone();
    app.run_on_main_thread(move || {
        let _ = tx.send(arrange(&handle));
    })
    .map_err(|e| e.to_string())?;
    rx.recv()
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

/// The same a moment later. macOS tells about a screen in the middle of other work, where no window can be made.
fn soon(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if let Err(why) = settle(&app) {
            crate::app::log(
                &app,
                &format!("the pet could not follow the screens: {why}"),
            );
        }
    });
}

fn arrange(app: &AppHandle) -> tauri::Result<()> {
    let now = app.state::<Now>();
    let everywhere = now.told().map(|pet| pet["everywhere"] == true);
    let (handle, other) = (app.clone(), app.clone());
    over::watch(
        everywhere.is_some(),
        move || soon(&handle),
        move || {
            let _ = other.emit("pet-ground", ());
        },
    );
    let screens = match everywhere {
        Some(everywhere) => wanted(all(app)?, everywhere),
        None => vec![],
    };
    now.places().set(screens.clone());
    for (n, label) in WINDOWS.into_iter().enumerate() {
        match (app.get_webview_window(label), screens.get(n)) {
            // It is still there until macOS has closed it, and then this runs again.
            (Some(_), _) if now.leaving().contains(label) => {}
            (Some(window), Some(screen)) => fit(&window, screen.room)?,
            (None, Some(screen)) => open(app, label, screen.room)?,
            (Some(window), None) => {
                now.leaving().insert(label);
                over::give_back(&window);
                // Closing only hides a window here, and a hidden pet would still walk.
                window.destroy()?;
            }
            (None, None) => {}
        }
    }
    app.emit("pet-look", ())
}

fn open(app: &AppHandle, label: &'static str, room: Area) -> tauri::Result<()> {
    let window = WebviewWindowBuilder::new(app, label, WebviewUrl::App("/#pet".into()))
        .title("Sift's pet")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        // It never gets the keyboard, and the first press on it counts.
        .focused(false)
        .focusable(false)
        .accept_first_mouse(true)
        .visible(false)
        .build()?;
    let handle = app.clone();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            handle.state::<Now>().leaving().remove(label);
            soon(&handle);
        }
    });
    // Before it shows, or it would cover the screen for a moment.
    window.set_ignore_cursor_events(true)?;
    fit(&window, room)?;
    over::show(&window)
}

fn fit(window: &WebviewWindow, room: Area) -> tauri::Result<()> {
    window.set_size(LogicalSize::new(room.width, room.height))?;
    window.set_position(LogicalPosition::new(room.x, room.y))
}

fn all(app: &AppHandle) -> tauri::Result<Vec<Screen>> {
    Ok(app
        .available_monitors()?
        .iter()
        .map(|m| {
            // Tauri multiplied by the scale of the screen itself, so this is exact also beside one with another scale.
            let scale = m.scale_factor();
            let area = |at: tauri::PhysicalPosition<i32>, size: tauri::PhysicalSize<u32>| {
                let (at, size) = (at.to_logical::<f64>(scale), size.to_logical::<f64>(scale));
                Area {
                    x: at.x,
                    y: at.y,
                    width: size.width,
                    height: size.height,
                }
            };
            let whole = area(*m.position(), *m.size());
            let room = area(m.work_area().position, m.work_area().size);
            Screen {
                whole,
                room,
                // macOS counts from the top left of the main screen.
                main: (whole.x, whole.y) == (0.0, 0.0),
            }
        })
        .collect())
}

/// Where the pointer is, in points. Tauri multiplies it by the scale of the main screen, wherever it is.
pub fn pointer(app: &AppHandle) -> tauri::Result<(f64, f64)> {
    let scale = app.primary_monitor()?.map_or(1.0, |m| m.scale_factor());
    let at = app.cursor_position()?.to_logical::<f64>(scale);
    Ok((at.x, at.y))
}
