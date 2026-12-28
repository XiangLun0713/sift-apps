//! New versions of Sift, from its releases on GitHub. Each download must carry the signature of the key in
//! `tauri.conf.json`, so a changed file is refused.

use crate::{feature, terminal};
use tauri::AppHandle;
use tauri_plugin_updater::UpdaterExt;

feature![newer_version, install_update];

/// The newer version, when there is one.
#[tauri::command]
async fn newer_version(app: AppHandle) -> Result<Option<String>, String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let found = updater.check().await.map_err(|e| e.to_string())?;
    Ok(found.map(|u| u.version))
}

/// Only after a click. Starts the new version when it is in place.
#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let found = updater.check().await.map_err(|e| e.to_string())?;
    let update = found.ok_or("This is the newest version")?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    terminal::end_all(&app);
    app.restart()
}
