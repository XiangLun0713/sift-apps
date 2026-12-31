use tauri::WebviewWindow;

pub fn on_full_screen(_: &WebviewWindow, _: impl Fn(bool) + 'static) -> tauri::Result<()> {
    Ok(())
}
