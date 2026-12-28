use objc2_app_kit::NSWorkspace;

pub fn wants_solid() -> bool {
    let mac = NSWorkspace::sharedWorkspace();
    mac.accessibilityDisplayShouldReduceTransparency()
        || mac.accessibilityDisplayShouldIncreaseContrast()
}
