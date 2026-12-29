//! The picture of Sift in the Dock while Sift runs. macOS shows the one of the app again once it quits.

use crate::feature;
use tauri::AppHandle;

feature![dock_icon];

#[cfg_attr(not(target_os = "macos"), path = "linux/dock.rs")]
mod mac;

macro_rules! pictures {
    ($($name:literal)*) => {
        /// Only pictures that come with Sift, by their name. Any other name gives Sift's own.
        fn picture(icon: Option<&str>) -> Option<&'static [u8]> {
            match icon {
                $(Some($name) => Some(include_bytes!(concat!("../icons/worlds/", $name, ".png"))),)*
                _ => None,
            }
        }
        #[cfg(test)]
        const NAMES: &[&str] = &[$($name),*];
    };
}
pictures! {
    "below-day"
    "below-night"
    "blackink-day"
    "blackink-night"
    "blackout-day"
    "blackout-night"
    "brutal-day"
    "brutal-night"
    "clockwork-day"
    "clockwork-night"
    "coldmoon-day"
    "coldmoon-night"
    "cyber-day"
    "cyber-night"
    "deadroot-day"
    "deadroot-night"
    "fieldhunt-day"
    "fieldhunt-night"
    "frenzy-day"
    "frenzy-night"
    "golden-day"
    "golden-night"
    "mended-day"
    "mended-night"
    "stillblade-day"
    "stillblade-night"
    "tangle-day"
    "tangle-night"
    "yellowflame-day"
    "yellowflame-night"
}

#[tauri::command(async)]
fn dock_icon(app: AppHandle, icon: Option<String>) -> Result<(), String> {
    let png = picture(icon.as_deref());
    app.run_on_main_thread(move || mac::show(png))
        .map_err(|e| format!("The picture in the Dock could not be changed: {e}"))
}

#[cfg(test)]
mod tests {
    use super::{NAMES, picture};

    #[test]
    fn only_pictures_that_come_with_sift_are_shown() {
        for icon in NAMES.iter().copied() {
            assert!(picture(Some(icon)).is_some_and(|p| p.starts_with(b"\x89PNG")));
        }
        assert_eq!(picture(Some("../tray")), None);
        assert_eq!(picture(None), None);
    }
}
