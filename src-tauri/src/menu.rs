//! The icon in the menu bar with its count, and the menu of the app.

use crate::{
    app::{log, reveal},
    feature,
    poll::poll,
};
use std::thread;
use tauri::{
    App, AppHandle, Emitter, Manager, State,
    menu::{Menu, MenuBuilder, MenuItem, MenuItemBuilder, PredefinedMenuItem},
    tray::TrayIconBuilder,
};

feature![set_waiting];

/// The first line of the menu, which says the count in words.
struct CountLine(MenuItem<tauri::Wry>);

/// The interface works out the groups, so it says how many need you.
#[tauri::command(async)]
fn set_waiting(app: AppHandle, line: State<'_, CountLine>, count: u64) {
    let _ = line.0.set_text(match count {
        0 => "Nothing needs your review".into(),
        1 => "1 PR needs your review".into(),
        n => format!("{n} PRs need your review"),
    });
    if let Some(tray) = app.tray_by_id("main") {
        let shown = tray.set_title((count > 0).then(|| count.to_string()));
        log(&app, &format!("menu bar: {count}, {shown:?}"));
    }
}

pub fn setup(app: &App) -> tauri::Result<()> {
    let line = MenuItemBuilder::new("Checking review requests")
        .enabled(false)
        .build(app)?;
    app.manage(CountLine(line.clone()));
    let menu = MenuBuilder::new(app)
        .item(&line)
        .separator()
        .item(&MenuItemBuilder::with_id("open", "Open Sift").build(app)?)
        .item(&MenuItemBuilder::with_id("check", "Check now").build(app)?)
        .separator()
        .quit()
        .build()?;
    TrayIconBuilder::with_id("main")
        .icon_templated(tauri::include_image!("icons/tray.png"))
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => reveal(app),
            "check" => {
                let app = app.clone();
                thread::spawn(move || poll(&app));
            }
            _ => {}
        })
        .build(app)?;

    // The usual menu of a Mac app, with Settings where people look for it.
    let menu = Menu::default(app.handle())?;
    if let Some(first) = menu.items()?.first().and_then(|m| m.as_submenu()) {
        let settings = MenuItemBuilder::with_id("settings", "Settings…")
            .accelerator("Cmd+,")
            .build(app)?;
        first.insert(&settings, 2)?;
        first.insert(&PredefinedMenuItem::separator(app)?, 3)?;
    }
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        if event.id().as_ref() == "settings" {
            reveal(app);
            let _ = app.emit("settings", ());
        }
    });
    Ok(())
}
