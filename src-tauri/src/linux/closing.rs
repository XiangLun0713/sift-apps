use tauri::WebviewWindow;

pub fn on_left(_: &WebviewWindow, _: impl Fn() + 'static) -> tauri::Result<()> {
    Ok(())
}
