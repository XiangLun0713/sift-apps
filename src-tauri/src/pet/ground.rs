//! Where the windows on your screens are, for a pet that walks on them. Place, size, order and a number that says it is
//! the same window as before. macOS puts the name of the app in the same record, and that is never read.

use super::screens::Area;
use objc2::{
    rc::{Retained, autoreleasepool},
    runtime::AnyObject,
};
use objc2_app_kit::NSEvent;
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString, ns_string};
use serde::Serialize;
use std::sync::atomic::{AtomicU32, Ordering};

type Record = NSDictionary<NSString, AnyObject>;

#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C-unwind" {
    /// Needs no permission. Without the one for recording the screen, macOS leaves out the titles.
    fn CGWindowListCopyWindowInfo(option: u32, relative: u32) -> *mut NSArray<Record>;
    /// How often something happened since you signed in. Only a number, and it needs no permission either.
    fn CGEventSourceCounterForEventType(state: i32, event: u32) -> u32;
}
/// Only what shows on a screen now, and not the desktop with its icons.
const SHOWN: u32 = 1 | 16;

/// Anything smaller is a tooltip, a bar or a part of another window.
const LEAST: (f64, f64) = (160.0, 100.0);
/// More than anyone sees at once, and enough to keep the way short to work out.
const MOST: usize = 30;

/// A window of an app, in points from the top left of the main screen.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Win {
    pub id: u32,
    pub at: Area,
}

/// The same from the top left of the room of one screen.
#[derive(Debug, PartialEq, Serialize)]
pub struct Cut {
    pub id: u32,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// All that a window of the pet learns, front to back.
#[derive(Debug, PartialEq, Serialize)]
pub struct Ground {
    pub windows: Vec<Cut>,
    /// The one you use, when it is on this screen.
    pub front: Option<u32>,
    /// Whether you use this screen.
    pub walks: bool,
}

/// What macOS says about anything on a screen.
struct Raw {
    id: f64,
    layer: f64,
    alpha: f64,
    at: Area,
}

/// Apps have their windows on layer 0. The menu bar, the Dock, menus, alerts and the pet itself are on others.
fn is_window(raw: &Raw) -> bool {
    let (width, height) = LEAST;
    raw.layer == 0.0 && raw.alpha > 0.1 && raw.at.width >= width && raw.at.height >= height
}

/// Those that reach into this room.
pub fn cut(seen: &[Win], room: &Area) -> Vec<Cut> {
    (seen.iter())
        .filter(|w| w.at.shared(room) > 0.0)
        .map(|w| Cut {
            id: w.id,
            x: w.at.x - room.x,
            y: w.at.y - room.y,
            width: w.at.width,
            height: w.at.height,
        })
        .collect()
}

fn number(record: &Record, key: &NSString) -> Option<f64> {
    let value = record.objectForKey(key)?;
    Some(value.downcast_ref::<NSNumber>()?.doubleValue())
}

fn raw(record: &Record) -> Option<Raw> {
    let bounds = record.objectForKey(ns_string!("kCGWindowBounds"))?;
    let bounds = bounds.downcast_ref::<NSDictionary>()?;
    // SAFETY: Apple says that this one holds four numbers by name, and each is checked to be a number.
    let bounds: &Record = unsafe { bounds.cast_unchecked() };
    Some(Raw {
        id: number(record, ns_string!("kCGWindowNumber"))?,
        layer: number(record, ns_string!("kCGWindowLayer"))?,
        alpha: number(record, ns_string!("kCGWindowAlpha"))?,
        at: Area {
            x: number(bounds, ns_string!("X"))?,
            y: number(bounds, ns_string!("Y"))?,
            width: number(bounds, ns_string!("Width"))?,
            height: number(bounds, ns_string!("Height"))?,
        },
    })
}

/// The windows on all screens, front to back.
pub fn seen() -> Vec<Win> {
    autoreleasepool(|_| {
        // SAFETY: a copy that is ours, of a type that is the same as an NSArray of dictionaries with names as keys.
        let all = unsafe { Retained::from_raw(CGWindowListCopyWindowInfo(SHOWN, 0)) };
        let Some(all) = all else {
            return vec![];
        };
        (all.iter())
            .filter_map(|record| raw(&record))
            .filter(is_window)
            .take(MOST)
            .map(|raw| Win {
                id: raw.id as u32,
                at: raw.at,
            })
            .collect()
    })
}

/// Whether a button of the mouse is down in any app, or the left one was since the last time anyone asked. The pet
/// looks so seldom while you are far away that it would miss a short press.
pub fn pressed() -> bool {
    static LAST: AtomicU32 = AtomicU32::new(0);
    // SAFETY: it takes two numbers and gives one. These stand for all of this session, and for the left button.
    let presses = unsafe { CGEventSourceCounterForEventType(0, 1) };
    let new = LAST.swap(presses, Ordering::Relaxed) != presses;
    new || NSEvent::pressedMouseButtons() != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    const AT: Area = Area {
        x: -300.0,
        y: 100.0,
        width: 800.0,
        height: 600.0,
    };

    #[test]
    fn only_windows_that_you_can_see_are_ground() {
        let raw = |layer: f64, alpha: f64, at: Area| Raw {
            id: 1.0,
            layer,
            alpha,
            at,
        };
        assert!(is_window(&raw(0.0, 1.0, AT)));
        // The pet, the Dock, the menu bar, a menu, and icons on the desktop.
        for layer in [3.0, 20.0, 24.0, 101.0, -2147483603.0] {
            assert!(!is_window(&raw(layer, 1.0, AT)), "{layer}");
        }
        assert!(!is_window(&raw(0.0, 0.0, AT)));
        assert!(!is_window(&raw(0.0, 1.0, Area { height: 40.0, ..AT })));
        assert!(!is_window(&raw(0.0, 1.0, Area { width: 40.0, ..AT })));
    }

    #[test]
    fn a_window_beside_the_room_is_not_in_it() {
        let room = Area { x: 500.0, ..AT };
        assert_eq!(cut(&[Win { id: 1, at: AT }], &room), []);
        let room = Area { x: 499.0, ..AT };
        assert_eq!(cut(&[Win { id: 1, at: AT }], &room)[0].x, -799.0);
    }

    #[test]
    fn what_the_pet_learns_holds_numbers_and_nothing_else() {
        let ground = Ground {
            windows: cut(&[Win { id: 1, at: AT }], &AT),
            front: Some(1),
            walks: true,
        };
        assert_eq!(
            serde_json::to_value(ground).unwrap(),
            serde_json::json!({
                "windows": [{ "id": 1, "x": 0.0, "y": 0.0, "width": 800.0, "height": 600.0 }],
                "front": 1,
                "walks": true,
            })
        );
    }

    #[test]
    fn macos_answers_without_a_question() {
        for win in seen() {
            assert!(win.at.width >= LEAST.0 && win.at.height >= LEAST.1);
        }
    }
}
