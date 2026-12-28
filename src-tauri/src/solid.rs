//! Whether macOS asks for less of what shines through. The engine of the page does not know about "Reduce transparency".

use crate::feature;
use objc2_app_kit::NSWorkspace;

feature![wants_solid];

#[tauri::command(async)]
fn wants_solid() -> bool {
    let mac = NSWorkspace::sharedWorkspace();
    mac.accessibilityDisplayShouldReduceTransparency()
        || mac.accessibilityDisplayShouldIncreaseContrast()
}
