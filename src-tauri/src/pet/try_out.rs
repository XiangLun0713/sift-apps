//! Temporary: drives the pet from a file on GitHub's Mac. Taken out before the pull request.
use super::*;
use std::{
    fs,
    sync::atomic::{AtomicU32, Ordering},
    thread,
    time::Duration,
};
use tauri::Manager;
pub static ASKS: [AtomicU32; 8] = [const { AtomicU32::new(0) }; 8];
fn say(text: &str) {
    use std::io::Write;
    let mut f = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open("/tmp/pet-said")
        .unwrap();
    let _ = writeln!(f, "{text}");
}
pub fn asked(ask: Ask) {
    say(&format!("  pet was asked: {ask:?}"));
}
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut n = 0;
        loop {
            thread::sleep(Duration::from_millis(200));
            n += 1;
            if n % 10 == 0 {
                let all: Vec<u32> = ASKS.iter().map(|a| a.swap(0, Ordering::Relaxed)).collect();
                say(&format!("  asks in 2 s: {:?}", &all[..4]));
            }
            let Ok(what) = fs::read_to_string("/tmp/pet-do") else {
                continue;
            };
            let _ = fs::remove_file("/tmp/pet-do");
            for word in what.split_whitespace() {
                let pet = |everywhere: bool, stays: bool, text: &str| {
                    Some(serde_json::json!({
                    "look": {"name":"Kopi","kind":"parts","body":"#f0b445","mark":"#fff1cf","ears":"cat","tail":"curl","coat":"plain","eyes":"dot","wear":"none"},
                    "stays": stays, "count": 2, "says": 1, "text": text, "opens": true, "theme": "light", "size": 13, "everywhere": everywhere}))
                };
                let to = match word {
                    "all" => pet(true, true, "kim needs your review of web #11."),
                    "walk" => pet(true, false, ""),
                    "main" => pet(false, false, ""),
                    "full" => {
                        let w = app.get_webview_window("main").unwrap();
                        let _ = w.set_fullscreen(!w.is_fullscreen().unwrap());
                        continue;
                    }
                    "front" => {
                        reveal(&app);
                        continue;
                    }
                    _ => None,
                };
                let done = set_pet(app.clone(), app.state::<Now>(), to);
                say(&format!(
                    "{word}: {done:?}; leaving {:?}",
                    app.state::<Now>().leaving()
                ));
            }
        }
    });
}
