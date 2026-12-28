use tauri::WebviewWindow;

pub fn zone() -> impl Fn(u64) -> i64 {
    |_| 0
}
pub fn watch(_: &WebviewWindow, _: impl Fn(bool) + 'static) -> tauri::Result<()> {
    Ok(())
}
