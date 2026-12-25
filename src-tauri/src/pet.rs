//! The pet on the desktop: a see-through window over all others, which lets every click through unless you go to the
//! pet. It decides nothing. It draws what the main window tells it, and passes on what you ask it.

use crate::{app::reveal, feature};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

feature![set_pet, pet_now, pet_pointer, pet_takes, ask_pet];

const WINDOW: &str = "pet";
/// All that the window of the pet may ask for. Everything else is refused before it runs.
const ITS_OWN: &[&str] = &["pet_now", "pet_pointer", "pet_takes", "ask_pet"];

/// Whether a window may use a command. Only the main window has all of them.
pub fn may_use(window: &str, command: &str) -> bool {
    window == "main" || (window == WINDOW && ITS_OWN.contains(&command))
}

/// How the pet looks and what it says, as the main window last told it.
#[derive(Default)]
pub struct Now(Mutex<Option<Value>>);

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Ask {
    /// What changed, or what to do first.
    Tell,
    /// The PR it speaks about.
    Open,
    /// That it stops speaking.
    Hush,
    /// Back into its window in Sift.
    Home,
}

/// Lets the pet out, changes it, or with nothing takes it off the desktop.
#[tauri::command(async)]
fn set_pet(app: AppHandle, now: State<'_, Now>, pet: Option<Value>) -> Result<(), String> {
    let out = pet.is_some();
    *now.0.lock().unwrap() = pet.clone();
    let window = app.get_webview_window(WINDOW);
    let done = match (window, out) {
        (Some(w), true) => fit(&w).and_then(|()| w.emit_to(WINDOW, "pet", pet)),
        // Closing only hides a window here, and a hidden pet would still walk.
        (Some(w), false) => w.destroy(),
        (None, true) => open(&app),
        (None, false) => Ok(()),
    };
    done.map_err(|e| e.to_string())
}

fn open(app: &AppHandle) -> tauri::Result<()> {
    let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("/#pet".into()))
        .title("Sift's pet")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        // It never gets the keyboard, and the first press on it counts.
        .focused(false)
        .focusable(false)
        .accept_first_mouse(true)
        .visible(false)
        .build()?;
    // Before it shows, or it would cover the screen for a moment.
    window.set_ignore_cursor_events(true)?;
    fit(&window)?;
    window.show()
}

/// Over the main screen, without the menu bar and the Dock, so the pet stands on the Dock.
fn fit(window: &WebviewWindow) -> tauri::Result<()> {
    if let Some(screen) = window.primary_monitor()? {
        let area = screen.work_area();
        window.set_position(area.position)?;
        window.set_size(area.size)?;
    }
    Ok(())
}

/// The pet asks once when it starts. After that it is told.
#[tauri::command]
fn pet_now(now: State<'_, Now>) -> Option<Value> {
    now.0.lock().unwrap().clone()
}

/// Where the pointer is, from the top left of the pet's window. It has to ask, because the window gets no mouse.
#[tauri::command]
fn pet_pointer(window: WebviewWindow) -> Result<(f64, f64), String> {
    let place = || {
        let (at, from) = (window.cursor_position()?, window.inner_position()?);
        let scale = window.scale_factor()?;
        Ok(within((at.x, at.y), (from.x, from.y), scale))
    };
    place().map_err(|e: tauri::Error| e.to_string())
}

fn within(at: (f64, f64), from: (i32, i32), scale: f64) -> (f64, f64) {
    (
        (at.0 - f64::from(from.0)) / scale,
        (at.1 - f64::from(from.1)) / scale,
    )
}

/// While it takes the mouse, a press goes to the pet and not to what lies under it.
#[tauri::command]
fn pet_takes(window: WebviewWindow, takes: bool) -> Result<(), String> {
    // Asked by the main window, this would make Sift itself deaf to the mouse.
    if window.label() != WINDOW {
        return Err("Only the pet's window lets the mouse through".into());
    }
    window
        .set_ignore_cursor_events(!takes)
        .map_err(|e| e.to_string())
}

/// Passes on what you asked the pet. The main window answers, and shows itself when there is a PR to see.
#[tauri::command(async)]
fn ask_pet(app: AppHandle, ask: Ask) -> Result<(), String> {
    if matches!(ask, Ask::Open | Ask::Home) {
        reveal(&app);
    }
    app.emit_to("main", "ask-pet", ask)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_pet_can_use_nothing_but_its_own_commands() {
        let all = crate::commands::names();
        assert!(all.len() > 50 && all.contains(&"review") && all.contains(&"merge"));
        let its: Vec<&str> = (all.iter().copied())
            .filter(|c| may_use(WINDOW, c))
            .collect();
        assert_eq!(its, ["pet_now", "pet_pointer", "pet_takes", "ask_pet"]);
        assert!(all.iter().all(|c| may_use("main", c)));
        assert!(!all.iter().any(|c| may_use("other", c)));
    }

    #[test]
    fn it_passes_on_only_these_four_questions() {
        for (text, ask) in [
            ("tell", Ask::Tell),
            ("open", Ask::Open),
            ("hush", Ask::Hush),
            ("home", Ask::Home),
        ] {
            assert_eq!(
                serde_json::from_value::<Ask>(text.into()).ok(),
                Some(ask),
                "{text}"
            );
        }
        for wrong in ["approve", "merge", "post", "Open", ""] {
            assert!(
                serde_json::from_value::<Ask>(wrong.into()).is_err(),
                "{wrong}"
            );
        }
    }

    #[test]
    fn the_pointer_is_counted_from_the_window() {
        assert_eq!(within((300.0, 150.0), (100, 50), 2.0), (100.0, 50.0));
        assert_eq!(within((0.0, 0.0), (0, 50), 1.0), (0.0, -50.0));
    }
}
