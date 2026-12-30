// Linux only runs the tests, with stand-ins for what macOS alone can do. What just they leave unused is no mistake.
#![cfg_attr(
    not(target_os = "macos"),
    allow(dead_code, unused_imports, reason = "used on a Mac")
)]

mod about;
mod after;
mod ai;
mod alerts;
mod allowed;
mod app;
mod browser;
mod changes;
mod checks;
mod clash;
mod claude;
mod closing;
mod code;
mod commands;
mod config;
mod dock;
mod draft;
mod edit;
mod find;
mod git;
mod github;
mod given;
mod guess;
mod handoff;
mod hear;
mod leftovers;
mod links;
#[cfg(test)]
mod live;
mod login;
mod market;
mod mcp;
mod menu;
#[cfg_attr(not(target_os = "macos"), path = "linux/notify.rs")]
mod notify;
mod open;
mod own;
mod pet;
mod places;
mod plans;
mod plugins;
mod poll;
mod pr;
mod puzzle;
mod questions;
mod quiet;
mod read;
mod report;
mod repos;
mod said;
mod same;
mod scars;
mod setup;
mod since;
mod solid;
mod stacks;
mod store;
mod taste;
mod terminal;
mod threads;
mod tone;
mod update;
mod uses;
mod weigh;
mod who;
mod workers;
mod write;

use app::{Shared, config, config_file, follow_link, from_alert, log, reveal, test_alert_now};
use claude::Reader;
use std::{thread, time::Duration};
use store::Store;
use tauri::Manager;

fn main() {
    // A plugin runs in a process of its own, which is Sift again but never the app.
    if plugins::ran_as_child() {
        return;
    }
    // An AI session starts Sift like this, to talk to it. No window opens.
    if let Some(key) = mcp::asked_for(std::env::args()) {
        return mcp::run(key);
    }
    workers::start();
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Shared::default())
        .manage(Reader::default())
        .manage(closing::Closing::default())
        .manage(links::Early::default())
        .manage(code::Trees::default())
        .manage(pet::Now::default())
        .manage(terminal::Terminal::default())
        .manage(update::Updates::default())
        .register_uri_scheme_protocol(terminal::WINDOW, terminal::serve::page)
        .invoke_handler(commands::run)
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                closing::close(window);
            }
            tauri::WindowEvent::Focused(true) if window.label() == "main" => poll::came_back(),
            _ => {}
        })
        .setup(|app| {
            update::begin(app.handle());
            report::start(app.handle());
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let store = Store::open(&dir.join("sift.db"))?;
            store.forget_older_than(30);
            match leftovers::clear(&store, &dir) {
                Ok(None) => {}
                Ok(Some(done)) => log(app.handle(), &done),
                Err(e) => log(app.handle(), &format!("phone: not all is removed, {e}")),
            }
            app.manage(store);
            if let Ok(file) = config_file(app.handle()) {
                ai::settings_in(file);
                ai::tidy();
            }
            if let Ok(c) = config(app.handle()) {
                config::speak_as(&c);
            }
            menu::setup(app)?;
            closing::watch(app.handle())?;

            let handle = app.handle().clone();
            notify::setup(move |pr, later| from_alert(&handle, pr, later));
            poll::start(app.handle().clone());
            mcp::watch(app.handle().clone());
            update::start(app.handle().clone());
            let has = |arg: &str| std::env::args().any(|a| a == arg);
            log(
                app.handle(),
                if has(login::FLAG) {
                    "started at login"
                } else {
                    "started"
                },
            );
            if !has(login::FLAG) {
                reveal(app.handle());
            }
            let test = has("--test-alert");
            let handle = app.handle().clone();
            thread::spawn(move || {
                // Leaves time to answer the permission question on the first start.
                thread::sleep(Duration::from_secs(if test { 8 } else { 1 }));
                log(&handle, &format!("alerts: {}", notify::permission()));
                if test {
                    log(&handle, &format!("test alert: {:?}", test_alert_now()));
                }
            });
            for link in app.state::<links::Early>().started() {
                follow_link(app.handle(), &link);
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Sift could not start")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                reveal(app);
            }
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = &event {
                let links = urls.iter().map(ToString::to_string).collect();
                for link in app.state::<links::Early>().come(links) {
                    follow_link(app, &link);
                }
            }
            // Nothing that was started in the terminal outlives Sift.
            if let tauri::RunEvent::Exit = event {
                closing::quit(app);
                terminal::end_all(app);
            }
        });
}
