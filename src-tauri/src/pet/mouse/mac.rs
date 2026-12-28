use objc2_app_kit::NSEvent;

#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C-unwind" {
    /// How often something happened since you signed in.
    fn CGEventSourceCounterForEventType(state: i32, event: u32) -> u32;
}

pub fn count(event: u32) -> u32 {
    // SAFETY: it takes two numbers and gives one. The first stands for all of this session.
    unsafe { CGEventSourceCounterForEventType(0, event) }
}

/// Whether a button is down now, in any app.
pub fn down() -> bool {
    NSEvent::pressedMouseButtons() != 0
}
