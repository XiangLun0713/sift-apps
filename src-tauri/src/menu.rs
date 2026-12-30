//! The menus of macOS: at the top of the screen, under the pointer, and at Sift's icons there and in the Dock. The
//! interface says what stands in them, and hears what is picked. What a line does is only known there.

use crate::{
    app::{log, reveal},
    feature,
    poll::poll,
};
use serde::{Deserialize, Serialize};
use std::{sync::Mutex, thread};
use tauri::{
    App, AppHandle, Emitter, Manager, State, WebviewWindow, Wry,
    menu::{
        CheckMenuItemBuilder, HELP_SUBMENU_ID, Menu, MenuBuilder, MenuItem, MenuItemBuilder,
        MenuItemKind, PredefinedMenuItem, Submenu, SubmenuBuilder,
    },
    tray::TrayIconBuilder,
};

#[cfg_attr(not(target_os = "macos"), path = "linux/menu.rs")]
mod mac;

feature![set_waiting, draw_menus, pop_menu];

/// A pick of a PR that waits starts with this. It comes from outside the window, so the window has to show.
const WAITING: &str = "pr/";

#[derive(Clone, Deserialize, PartialEq)]
#[serde(untagged)]
enum Line {
    Item(Item),
    /// What macOS does itself, such as Copy.
    Own {
        own: String,
    },
    Rule(String),
}
#[derive(Clone, Deserialize, PartialEq)]
struct Item {
    id: String,
    name: String,
    key: Option<String>,
    on: Option<bool>,
    off: bool,
    menu: Option<Vec<Line>>,
}
#[derive(Clone, Deserialize, PartialEq)]
struct Named {
    name: String,
    lines: Vec<Line>,
}

/// What stands in the menus now, so that only what changed is touched. A menu that is open would close otherwise.
#[derive(Default)]
struct Drawn(Mutex<(Vec<Named>, Vec<Line>)>);

#[derive(Clone, Serialize)]
struct Picked<'a> {
    id: &'a str,
    /// Its key was pressed. A text box or an open sheet can then have more right to it.
    key: bool,
    /// That key is held.
    again: bool,
}

/// `&` marks a letter in other systems, and is taken out unless there are two. A title may have one.
fn written(name: &str) -> String {
    name.replace('&', "&&")
}

fn own(app: &AppHandle, name: &str) -> tauri::Result<PredefinedMenuItem<Wry>> {
    match name {
        "close" => PredefinedMenuItem::close_window(app, None),
        "redo" => PredefinedMenuItem::redo(app, None),
        "cut" => PredefinedMenuItem::cut(app, None),
        "copy" => PredefinedMenuItem::copy(app, None),
        "paste" => PredefinedMenuItem::paste(app, None),
        "all" => PredefinedMenuItem::select_all(app, None),
        "full" => PredefinedMenuItem::fullscreen(app, None),
        _ => PredefinedMenuItem::separator(app),
    }
}

fn build(app: &AppHandle, line: &Line) -> tauri::Result<MenuItemKind<Wry>> {
    let i = match line {
        Line::Item(i) => i,
        Line::Own { own: name } => return Ok(MenuItemKind::Predefined(own(app, name)?)),
        Line::Rule(_) => {
            return Ok(MenuItemKind::Predefined(PredefinedMenuItem::separator(
                app,
            )?));
        }
    };
    let name = written(&i.name);
    if let Some(lines) = &i.menu {
        let sub = SubmenuBuilder::with_id(app, &i.id, name)
            .enabled(!i.off)
            .build()?;
        fill(app, &sub, lines)?;
        return Ok(MenuItemKind::Submenu(sub));
    }
    if let Some(on) = i.on {
        let mut item = CheckMenuItemBuilder::with_id(&i.id, name)
            .checked(on)
            .enabled(!i.off);
        if let Some(key) = &i.key {
            item = item.accelerator(key);
        }
        return Ok(MenuItemKind::Check(item.build(app)?));
    }
    let mut item = MenuItemBuilder::with_id(&i.id, name).enabled(!i.off);
    if let Some(key) = &i.key {
        item = item.accelerator(key);
    }
    Ok(MenuItemKind::MenuItem(item.build(app)?))
}

fn fill(app: &AppHandle, menu: &Submenu<Wry>, lines: &[Line]) -> tauri::Result<()> {
    while menu.remove_at(0)?.is_some() {}
    for line in lines {
        menu.append(&build(app, line)?)?;
    }
    Ok(())
}

/// Whether a line can stay, with at most other words, another tick or another colour.
fn stays(was: &Line, is: &Line) -> bool {
    match (was, is) {
        (Line::Item(a), Line::Item(b)) => {
            a.id == b.id
                && a.key == b.key
                && a.on.is_some() == b.on.is_some()
                && a.menu.is_some() == b.menu.is_some()
        }
        _ => was == is,
    }
}

fn redraw(app: &AppHandle, menu: &Submenu<Wry>, was: &[Line], is: &[Line]) -> tauri::Result<()> {
    if was == is {
        return Ok(());
    }
    let there = menu.items()?;
    if there.len() != is.len()
        || was.len() != is.len()
        || !was.iter().zip(is).all(|(a, b)| stays(a, b))
    {
        return fill(app, menu, is);
    }
    for ((a, b), item) in was.iter().zip(is).zip(there) {
        let (Line::Item(a), Line::Item(b)) = (a, b) else {
            continue;
        };
        if a == b {
            continue;
        }
        let name = written(&b.name);
        match item {
            MenuItemKind::MenuItem(m) => {
                m.set_text(name)?;
                m.set_enabled(!b.off)?;
            }
            MenuItemKind::Check(m) => {
                m.set_text(name)?;
                m.set_enabled(!b.off)?;
                m.set_checked(b.on == Some(true))?;
            }
            MenuItemKind::Submenu(m) => {
                m.set_text(name)?;
                m.set_enabled(!b.off)?;
                let lines = |i: &Item| i.menu.clone().unwrap_or_default();
                redraw(app, &m, &lines(a), &lines(b))?;
            }
            _ => {}
        }
    }
    Ok(())
}

/// Puts the menus of Sift between the ones that macOS wants: the app first, and Window and Help last.
fn draw(app: &AppHandle, was: &[Named], is: &[Named]) -> tauri::Result<()> {
    let Some(menu) = app.menu() else {
        return Ok(());
    };
    for (place, one) in (1..).zip(is) {
        let empty = Vec::new();
        let old = was.iter().find(|m| m.name == one.name);
        let there = if one.name == "Help" {
            menu.get(HELP_SUBMENU_ID)
        } else {
            menu.items()?.into_iter().nth(place)
        };
        let there = there.as_ref().and_then(|m| m.as_submenu());
        match (there, old) {
            (Some(sub), _) if one.name == "Help" => {
                redraw(app, sub, old.map_or(&empty, |o| &o.lines), &one.lines)?;
            }
            (Some(sub), Some(old)) => redraw(app, sub, &old.lines, &one.lines)?,
            // The first time. What stood there with this name was the one Tauri comes with.
            _ => {
                if there.is_some_and(|m| m.text().is_ok_and(|t| t == one.name)) {
                    menu.remove_at(place)?;
                }
                let sub = SubmenuBuilder::new(app, &one.name).build()?;
                fill(app, &sub, &one.lines)?;
                menu.insert(&sub, place)?;
            }
        }
    }
    Ok(())
}

/// Its own lines stand below: the count above them, and what Sift always offers under them.
fn draw_waiting(app: &AppHandle, was: usize, is: &[Line]) -> tauri::Result<()> {
    let tray = app.state::<TrayMenu>();
    for _ in 0..was {
        tray.0.remove_at(1)?;
    }
    for (n, line) in is.iter().enumerate() {
        tray.0.insert(&build(app, line)?, n + 1)?;
    }
    Ok(())
}

#[tauri::command(async)]
fn draw_menus(app: AppHandle, bar: Vec<Named>, waiting: Vec<Line>) -> Result<(), String> {
    let of = app.clone();
    app.run_on_main_thread(move || {
        let state = of.state::<Drawn>();
        let mut now = state.0.lock().unwrap();
        if now.0 != bar {
            if let Err(e) = draw(&of, &now.0, &bar) {
                log(&of, &format!("the menus could not be drawn: {e}"));
            }
            now.0 = bar;
        }
        if now.1 != waiting {
            if let Err(e) = draw_waiting(&of, now.1.len(), &waiting) {
                log(&of, &format!("the waiting PRs could not be drawn: {e}"));
            }
            let names = waiting.iter().filter_map(|l| match l {
                Line::Item(i) => Some((i.id.clone(), written(&i.name))),
                _ => None,
            });
            mac::in_the_dock(names.collect());
            now.1 = waiting;
        }
    })
    .map_err(|e| format!("The menus could not be drawn: {e}"))
}

/// Opens where the pointer is, also on another screen or beyond the edge of the window.
#[tauri::command(async)]
fn pop_menu(window: WebviewWindow, lines: Vec<Line>) -> Result<(), String> {
    let app = window.app_handle().clone();
    app.run_on_main_thread(move || {
        mac::alone(move || {
            if let Err(e) = pop(&window, &lines) {
                log(
                    window.app_handle(),
                    &format!("a menu could not be opened: {e}"),
                );
            }
        });
    })
    .map_err(|e| format!("The menu could not be opened: {e}"))
}

fn pop(window: &WebviewWindow, lines: &[Line]) -> tauri::Result<()> {
    let app = window.app_handle();
    let menu = Menu::new(app)?;
    for line in lines {
        menu.append(&build(app, line)?)?;
    }
    window.popup_menu(&menu)
}

/// Says what was picked. The page knows what it does, and whether it still can.
fn pick(app: &AppHandle, id: &str) {
    let held = mac::key_held();
    let front = app
        .get_webview_window("main")
        .is_some_and(|w| w.is_focused().unwrap_or(false));
    // In the terminal and in other windows a key is not about the PR.
    if held.is_some() && !front && !id.starts_with(WAITING) {
        return;
    }
    if held.is_none() || id.starts_with(WAITING) {
        reveal(app);
    }
    let (key, again) = (held.is_some(), held == Some(true));
    let _ = app.emit_to("main", "menu", Picked { id, key, again });
}

/// The first line of the menu, which says the count in words.
struct CountLine(MenuItem<Wry>);
/// The menu of the icon at the top of the screen.
struct TrayMenu(Menu<Wry>);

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
    app.manage(Drawn::default());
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
        .build(app)?;
    app.manage(TrayMenu(menu));

    // The usual menu of a Mac app, with Settings where people look for it. The rest comes once the interface is there.
    let menu = Menu::default(app.handle())?;
    if let Some(first) = menu.items()?.first().and_then(|m| m.as_submenu()) {
        let settings = MenuItemBuilder::with_id("settings", "Settings…")
            .accelerator("Cmd+,")
            .build(app)?;
        first.insert(&settings, 2)?;
        first.insert(&PredefinedMenuItem::separator(app)?, 3)?;
    }
    app.set_menu(menu)?;
    mac::in_the_dock(Vec::new());
    // Tauri tells every listener of every menu, so there is one.
    app.on_menu_event(|app, event| match event.id().as_ref() {
        "open" => reveal(app),
        "check" => {
            let app = app.clone();
            thread::spawn(move || poll(&app));
        }
        "settings" => {
            reveal(app);
            let _ = app.emit("settings", ());
        }
        id => pick(app, id),
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{from_value, json};

    fn line(v: serde_json::Value) -> Line {
        from_value(v).unwrap()
    }

    #[test]
    fn a_line_is_a_rule_one_of_macos_or_one_of_sift() {
        assert!(matches!(line(json!("-")), Line::Rule(_)));
        assert!(matches!(line(json!({ "own": "copy" })), Line::Own { .. }));
        let sort = json!({ "id": "View/Sort", "name": "Sort", "off": false, "menu": ["-"] });
        assert!(
            matches!(line(sort), Line::Item(i) if i.menu.as_ref().is_some_and(|m| m.len() == 1))
        );
    }

    #[test]
    fn a_menu_stays_open_when_only_words_ticks_or_grey_change() {
        let was = json!({ "id": "View/All", "name": "Show everything", "key": "Cmd+.", "on": true, "off": false });
        let with = |name: &str, v: serde_json::Value| {
            let mut is = was.clone();
            is[name] = v;
            stays(&line(was.clone()), &line(is))
        };
        assert!(with("name", json!("Show less")) && with("on", json!(false)));
        assert!(with("off", json!(true)));
        assert!(!with("id", json!("View/Other")) && !with("key", json!("Cmd+K")));
        assert!(!with("on", json!(null)) && !with("menu", json!([])));
        assert!(!stays(&line(json!("-")), &line(was)));
    }

    #[test]
    fn a_title_keeps_its_and_sign() {
        assert_eq!(written("Search & sort"), "Search && sort");
    }
}
