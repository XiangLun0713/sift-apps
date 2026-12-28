pub type App = ();

pub fn owner(_: &str) -> Option<String> {
    None
}
pub fn sift() -> App {}
pub fn give(_: &App, _: &str) -> Result<(), String> {
    Err("Only macOS can change it".into())
}
pub fn place(_: &str) -> Option<App> {
    None
}
