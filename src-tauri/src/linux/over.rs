use tauri::WebviewWindow;

pub fn watch(_: bool, _: impl Fn() + Clone + 'static, _: impl Fn() + Clone + 'static) {}
pub fn show(_: &WebviewWindow) -> tauri::Result<()> {
    Ok(())
}
pub fn give_back(_: &WebviewWindow) {}
