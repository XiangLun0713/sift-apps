//! The pet on the desktop: a see-through window over all others on each screen, which lets every click through unless
//! you go to the pet. It decides nothing. It draws what the main window tells it, and passes on what you ask it.

use crate::{app::reveal, feature};
use ground::Ground;
use screens::{Places, Pointer, WINDOWS};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashSet,
    sync::{Mutex, MutexGuard},
};
use tauri::{AppHandle, Emitter, State, WebviewWindow};

mod ground;
mod mouse;
mod others;
mod over;
mod screens;
mod windows;

feature![
    set_pet,
    pet_now,
    pet_pointer,
    pet_ground,
    pet_takes,
    ask_pet
];

/// All that the windows of the pet may ask for. Everything else is refused before it runs.
const ITS_OWN: &[&str] = &[
    "pet_now",
    "pet_pointer",
    "pet_ground",
    "pet_takes",
    "ask_pet",
];

/// Whether a window may use a command. Only the main window has all of them.
pub fn may_use(window: &str, command: &str) -> bool {
    window == "main" || (WINDOWS.contains(&window) && ITS_OWN.contains(&command))
}

/// How the pet is out on the desktop.
#[derive(Default)]
pub struct Now {
    /// How it looks and what it says, as the main window last told it. Nothing while it is not out.
    told: Mutex<Option<Value>>,
    places: Mutex<Places>,
    /// Windows that were told to close and are not gone yet.
    leaving: Mutex<HashSet<&'static str>>,
}

impl Now {
    fn told(&self) -> Option<Value> {
        self.told.lock().unwrap().clone()
    }
    fn places(&self) -> MutexGuard<'_, Places> {
        self.places.lock().unwrap()
    }
    fn leaving(&self) -> MutexGuard<'_, HashSet<&'static str>> {
        self.leaving.lock().unwrap()
    }
}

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
    if let Some(pet) = &pet {
        others::check(pet)?;
    }
    *now.told.lock().unwrap() = pet.clone();
    windows::settle(&app)?;
    match pet {
        Some(pet) => app.emit("pet", pet).map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

/// The pet asks once when it starts. After that it is told.
#[tauri::command]
fn pet_now(now: State<'_, Now>) -> Option<Value> {
    now.told()
}

/// Where the pointer is, from the top left of this window of the pet, and whether a button is down. It has to ask,
/// because the window gets no mouse.
/// Nothing when the pointer is over another screen: the window there is told to look, and this one can stop.
/// With `waits` it answers once you used the mouse, so that a pet that nobody goes to wakes nothing. That is why this
/// is not on the main thread.
#[tauri::command(async)]
fn pet_pointer(
    app: AppHandle,
    window: WebviewWindow,
    now: State<'_, Now>,
    waits: bool,
) -> Result<Option<(f64, f64, bool)>, String> {
    if waits {
        mouse::wait();
    }
    let pressed = mouse::pressed();
    let at = windows::pointer(&app).map_err(|e| e.to_string())?;
    let found = now.places().pointer(window.label(), at);
    if let Some(Pointer::Elsewhere { new: true }) = found {
        app.emit("pet-look", ()).map_err(|e| e.to_string())?;
    }
    Ok(match found {
        Some(Pointer::Here(x, y)) => Some((x, y, pressed)),
        _ => None,
    })
}

/// The windows on the screen of this window of the pet, in numbers only. Nothing while it may not walk on them.
/// Not on the main thread, so that Sift never waits for it.
#[tauri::command(async)]
fn pet_ground(
    app: AppHandle,
    window: WebviewWindow,
    now: State<'_, Now>,
) -> Result<Option<Ground>, String> {
    if now.told().is_none_or(|pet| pet["windows"] != true) {
        return Ok(None);
    }
    let seen = ground::seen();
    let Some((ground, moved)) = now.places().ground(window.label(), &seen) else {
        return Ok(None);
    };
    // You went to another screen, and the pet there hears that it is its turn.
    if moved {
        app.emit("pet-ground", ()).map_err(|e| e.to_string())?;
    }
    Ok(Some(ground))
}

/// While it takes the mouse, a press goes to the pet and not to what lies under it.
#[tauri::command]
fn pet_takes(window: WebviewWindow, takes: bool) -> Result<(), String> {
    // Asked by the main window, this would make Sift itself deaf to the mouse.
    if !WINDOWS.contains(&window.label()) {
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
        for window in WINDOWS {
            let its: Vec<&str> = (all.iter().copied())
                .filter(|c| may_use(window, c))
                .collect();
            assert_eq!(its, ITS_OWN);
            assert_eq!(
                its,
                [
                    "pet_now",
                    "pet_pointer",
                    "pet_ground",
                    "pet_takes",
                    "ask_pet"
                ]
            );
        }
        assert!(all.iter().all(|c| may_use("main", c)));
        for wrong in [
            "other", "pet-", "pet-1", "pet-9", "pet-22", "petal", "Pet", "",
        ] {
            assert!(!all.iter().any(|c| may_use(wrong, c)), "{wrong}");
        }
    }

    #[test]
    fn tauri_lets_the_same_windows_listen_and_no_others() {
        let file = include_str!("../capabilities/pet.json");
        let allowed: Value = serde_json::from_str(file).unwrap();
        assert_eq!(allowed["windows"], serde_json::json!(WINDOWS));
        assert_eq!(
            allowed["permissions"],
            serde_json::json!(["core:event:allow-listen", "core:event:allow-unlisten"])
        );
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
}
