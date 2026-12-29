use objc2::{AllocAnyThread, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSImage};
use objc2_foundation::NSData;

/// Without a picture the app has its own again.
pub fn show(png: Option<&[u8]>) {
    let Some(main) = MainThreadMarker::new() else {
        return;
    };
    let image = png.and_then(|p| NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(p)));
    unsafe { NSApplication::sharedApplication(main).setApplicationIconImage(image.as_deref()) };
}
