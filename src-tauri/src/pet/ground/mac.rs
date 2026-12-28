//! The list of windows as macOS gives it.

use super::{Area, MOST, Raw, Win, is_window};
use objc2::{
    rc::{Retained, autoreleasepool},
    runtime::AnyObject,
};
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString, ns_string};

type Record = NSDictionary<NSString, AnyObject>;

#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C-unwind" {
    /// Needs no permission. Without the one for recording the screen, macOS leaves out the titles.
    fn CGWindowListCopyWindowInfo(option: u32, relative: u32) -> *mut NSArray<Record>;
}
/// Only what shows on a screen now, and not the desktop with its icons.
const SHOWN: u32 = 1 | 16;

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
