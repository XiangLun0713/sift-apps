//! Whether macOS asks for less of what shines through. The engine of the page does not know about "Reduce transparency".

use crate::feature;

feature![wants_solid];

#[cfg_attr(not(target_os = "macos"), path = "linux/solid.rs")]
mod mac;

#[tauri::command(async)]
fn wants_solid() -> bool {
    mac::wants_solid()
}
