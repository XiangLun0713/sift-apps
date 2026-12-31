pub fn alone(f: impl Fn() + 'static) {
    f();
}
pub fn key_held() -> Option<bool> {
    None
}
pub fn in_the_dock(_waiting: Vec<(String, String)>) {}
