//! Temporary trial: where a terminal can stand. Made-up app, taken out again.
use portable_pty::{ChildKiller, CommandBuilder, MasterPty, PtySize, native_pty_system};
use std::{
    fs::OpenOptions,
    io::{Read, Write},
    sync::{Condvar, Mutex},
    thread,
    time::Duration,
};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, State, Webview, WebviewUrl, Wry,
    ipc::{Channel, Invoke, InvokeResponseBody},
};

fn say(line: &str) {
    let at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() % 10_000_000;
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open("/tmp/trial-said") {
        let _ = writeln!(f, "{at} {line}");
    }
}

fn way() -> String {
    std::fs::read_to_string("/tmp/trial-way").unwrap_or_default().trim().into()
}

struct Term {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    killer: Box<dyn ChildKiller + Send + Sync>,
    pid: i32,
}
#[derive(Default)]
struct Terms(Mutex<Option<Term>>, Mutex<usize>, Condvar);

const MAIN: &[&str] = &["review", "open_panel", "place", "show_panel", "close_panel", "focus_on", "note"];
const TERMINAL: &[&str] = &["term_start", "term_write", "term_size", "term_took", "term_close", "note", "sift_key"];
fn may_use(view: &str, command: &str) -> bool {
    match view {
        "main" => MAIN.contains(&command),
        "terminal" => TERMINAL.contains(&command),
        _ => false,
    }
}

fn view(app: &AppHandle, label: &str) -> Option<Webview> {
    #[cfg(feature = "child")]
    return app.get_webview(label);
    #[cfg(not(feature = "child"))]
    app.get_webview_window(label).map(|w| AsRef::<Webview>::as_ref(&w).clone())
}

#[tauri::command]
fn review() -> &'static str {
    "reviewed"
}
#[tauri::command]
fn note(webview: Webview, text: String) {
    say(&format!("[{}] {text}", webview.label()));
}

fn url() -> WebviewUrl {
    if std::path::Path::new("/tmp/trial-scheme").exists() {
        WebviewUrl::CustomProtocol("terminal://localhost/term.html".parse().unwrap())
    } else {
        WebviewUrl::App("term.html".into())
    }
}

#[tauri::command(async)]
fn open_panel(app: AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    let e = |e: tauri::Error| e.to_string();
    let main_window = view(&app, "main").ok_or("no main")?.window();
    match way().as_str() {
        #[cfg(feature = "child")]
        "child" => {
            main_window
                .add_child(
                    tauri::webview::WebviewBuilder::new("terminal", url()).accept_first_mouse(true),
                    LogicalPosition::new(x, y),
                    LogicalSize::new(w, h),
                )
                .map_err(e)?;
        }
        kind => {
            let builder = tauri::WebviewWindowBuilder::new(&app, "terminal", url())
                .decorations(false)
                .shadow(false)
                .resizable(false)
                .accept_first_mouse(true)
                .inner_size(w, h)
                .visible(false);
            let builder = if kind == "window" {
                builder.parent(&app.get_webview_window("main").unwrap()).map_err(e)?
            } else {
                builder
            };
            let window = builder.build().map_err(e)?;
            #[cfg(target_os = "macos")]
            if kind == "moved" {
                mac::move_in(&app).map_err(e)?;
            }
            mac_place(&app, x, y, w, h)?;
            if kind == "window" {
                window.show().map_err(e)?;
            }
        }
    }
    say(&format!("way {}: get_webview_window(main) is {}", way(), app.get_webview_window("main").is_some()));
    let _ = main_window;
    Ok(())
}

fn mac_place(app: &AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    mac::place(app, way() == "window", x, y, w, h).map_err(|e| e.to_string())?;
    let _ = (app, x, y, w, h);
    Ok(())
}

#[tauri::command]
fn place(app: AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    if way() == "child" {
        let Some(v) = view(&app, "terminal") else { return Ok(()) };
        return v
            .set_bounds(tauri::Rect { position: LogicalPosition::new(x, y).into(), size: LogicalSize::new(w, h).into() })
            .map_err(|e| e.to_string());
    }
    mac_place(&app, x, y, w, h)
}

#[tauri::command]
fn show_panel(app: AppHandle, on: bool) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    mac::show(&app, way() == "window", on).map_err(|e| e.to_string())?;
    let _ = (app, on);
    Ok(())
}

#[tauri::command]
fn focus_on(app: AppHandle, label: String) -> Result<(), String> {
    let v = view(&app, &label).ok_or("none")?;
    if way() == "window" {
        v.window().set_focus().map_err(|e| e.to_string())?;
    }
    v.set_focus().map_err(|e| e.to_string())
}

/// ⌘K and the like go one way, from the terminal to Sift.
#[tauri::command]
fn sift_key(app: AppHandle, key: String) -> Result<(), String> {
    if key != "k" {
        return Err("not a key of Sift".into());
    }
    focus_on(app.clone(), "main".into())?;
    app.emit_to("main", "terminal-key", key).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn close_panel(app: AppHandle) -> Result<(), String> {
    end(&app);
    let Some(v) = view(&app, "terminal") else { return Ok(()) };
    if way() == "child" {
        v.close().map_err(|e| e.to_string())?;
    } else {
        #[cfg(target_os = "macos")]
        if way() == "moved" {
            mac::take_out(&app).map_err(|e| e.to_string())?;
        }
        v.window().destroy().map_err(|e| e.to_string())?;
    }
    thread::sleep(Duration::from_millis(500));
    say(&format!("closed: get_webview_window(main) is {}", app.get_webview_window("main").is_some()));
    if let Some(m) = view(&app, "main") {
        let _ = m.set_focus();
    }
    Ok(())
}

#[tauri::command(async)]
fn term_start(app: AppHandle, terms: State<'_, Terms>, out: Channel<InvokeResponseBody>, cols: u16, rows: u16) -> Result<(), String> {
    let e = |e: anyhow::Error| e.to_string();
    let pair = native_pty_system()
        .openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(e)?;
    let mut cmd = CommandBuilder::new_default_prog();
    if !std::path::Path::new("/tmp/trial-bare").exists() {
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        if std::env::var_os("LANG").is_none() {
            cmd.env("LANG", "en_US.UTF-8");
        }
    }
    say(&format!(
        "app env: PATH={:?} LANG={:?} TERM={:?} SHELL={:?} ; starts {}",
        std::env::var("PATH"), std::env::var("LANG"), std::env::var("TERM"), std::env::var("SHELL"), cmd.get_shell()
    ));
    let mut child = pair.slave.spawn_command(cmd).map_err(e)?;
    drop(pair.slave);
    let pid = child.process_id().unwrap() as i32;
    say(&format!("shell pid {pid}"));
    let mut reader = pair.master.try_clone_reader().map_err(e)?;
    *terms.0.lock().unwrap() = Some(Term {
        writer: pair.master.take_writer().map_err(e)?,
        killer: child.clone_killer(),
        master: pair.master,
        pid,
    });
    *terms.1.lock().unwrap() = 0;
    thread::spawn(move || {
        let terms = app.state::<Terms>();
        let mut buf = vec![0; 65536];
        while let Ok(n @ 1..) = reader.read(&mut buf) {
            // Stops reading while the page has a megabyte to draw, so the program waits and nothing piles up.
            let mut waiting = terms.1.lock().unwrap();
            while *waiting > 1_000_000 {
                let (w, late) = terms.2.wait_timeout(waiting, Duration::from_secs(5)).unwrap();
                waiting = w;
                if late.timed_out() { *waiting = 0; }
            }
            *waiting += n;
            drop(waiting);
            if out.send(InvokeResponseBody::Raw(buf[..n].to_vec())).is_err() { break; }
        }
        say(&format!("reader ended, shell gave {:?}", child.wait().map(|s| s.exit_code())));
    });
    Ok(())
}
#[tauri::command]
fn term_took(terms: State<'_, Terms>, bytes: usize) {
    let mut w = terms.1.lock().unwrap();
    *w = w.saturating_sub(bytes);
    terms.2.notify_all();
}
#[tauri::command]
fn term_write(terms: State<'_, Terms>, text: String) -> Result<(), String> {
    match terms.0.lock().unwrap().as_mut() {
        Some(t) => t.writer.write_all(text.as_bytes()).map_err(|e| e.to_string()),
        None => Err("no shell".into()),
    }
}
#[tauri::command]
fn term_size(terms: State<'_, Terms>, cols: u16, rows: u16) -> Result<(), String> {
    match terms.0.lock().unwrap().as_ref() {
        Some(t) => t.master.resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 }).map_err(|e| e.to_string()),
        None => Ok(()),
    }
}
#[tauri::command(async)]
fn term_close(app: AppHandle) {
    end(&app);
}

/// All processes whose session is the shell's.
fn session(shell: i32) -> Vec<i32> {
    let out = std::process::Command::new("/bin/ps").args(["-axo", "pid="]).output().map(|o| o.stdout).unwrap_or_default();
    String::from_utf8_lossy(&out)
        .split_whitespace()
        .filter_map(|p| p.parse().ok())
        // SAFETY: only asks.
        .filter(|p| *p != shell && unsafe { libc::getsid(*p) } == shell)
        .collect()
}

/// `drop` only lets go of the terminal. `all` then also ends what is left of its session.
fn end(app: &AppHandle) {
    let Some(mut t) = app.state::<Terms>().0.lock().unwrap().take() else { return };
    let all = !std::path::Path::new("/tmp/trial-drop").exists();
    let before = session(t.pid);
    let pid = t.pid;
    say(&format!("closing, all={all}: shell {pid}, in its session {before:?}"));
    if all { let _ = t.killer.kill(); }
    drop(t);
    if all {
        for signal in [libc::SIGHUP, libc::SIGKILL] {
            for p in &before {
                // The shell may be gone, so its session is asked for each one again.
                // SAFETY: a signal to a process that still belongs to the shell's session.
                unsafe { if libc::getsid(*p) == pid { libc::kill(*p, signal); } }
            }
            thread::sleep(Duration::from_millis(700));
        }
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use super::*;
    use objc2::{msg_send, rc::Retained, runtime::AnyObject};
    use objc2_app_kit::{NSView, NSWindow};
    use objc2_foundation::{NSNotFound, NSPoint, NSRange, NSRect, NSSize, NSString};
    use std::cell::RefCell;

    thread_local! { static HOME: RefCell<Option<Retained<NSView>>> = const { RefCell::new(None) }; }

    fn native(v: &Webview) -> tauri::Result<(Retained<NSView>, Retained<NSWindow>)> {
        let (tx, rx) = std::sync::mpsc::channel();
        v.with_webview(move |p| {
            let _ = tx.send((p.inner() as usize, p.ns_window() as usize));
        })?;
        let (a, b) = rx.recv().unwrap();
        // SAFETY: both are there as long as the webview is.
        Ok(unsafe { (Retained::retain(a as *mut NSView).unwrap(), Retained::retain(b as *mut NSWindow).unwrap()) })
    }
    fn on_main(app: &AppHandle, f: impl FnOnce(&AppHandle) -> tauri::Result<()> + Send + 'static) -> tauri::Result<()> {
        let (tx, rx) = std::sync::mpsc::channel();
        let a = app.clone();
        app.run_on_main_thread(move || { let _ = tx.send(f(&a)); })?;
        rx.recv().unwrap()
    }
    pub fn move_in(app: &AppHandle) -> tauri::Result<()> {
        on_main(app, |app| {
            let (term, _) = native(&view(app, "terminal").unwrap())?;
            let (_, main) = native(&view(app, "main").unwrap())?;
            HOME.set(unsafe { term.superview() });
            main.contentView().unwrap().addSubview(&term);
            // Stays at the top left when the window grows, until the page says where it goes.
            term.setAutoresizingMask(objc2_app_kit::NSAutoresizingMaskOptions::ViewMinYMargin);
            say("the view stands in the main window");
            Ok(())
        })
    }
    pub fn take_out(app: &AppHandle) -> tauri::Result<()> {
        on_main(app, |app| {
            let (term, _) = native(&view(app, "terminal").unwrap())?;
            match HOME.take() { Some(home) => home.addSubview(&term), None => term.removeFromSuperview() }
            Ok(())
        })
    }
    pub fn place(app: &AppHandle, window: bool, x: f64, y: f64, w: f64, h: f64) -> tauri::Result<()> {
        on_main(app, move |app| {
            let (Some(t), Some(m)) = (view(app, "terminal"), view(app, "main")) else { return Ok(()) };
            let (term, own) = native(&t)?;
            let (_, main) = native(&m)?;
            let content = main.contentView().unwrap();
            let room = content.bounds();
            let up = |y: f64| if content.isFlipped() && !window { y } else { room.size.height - y - h };
            let rect = NSRect::new(NSPoint::new(x, up(y)), NSSize::new(w, h));
            if window {
                let at = main.convertRectToScreen(content.convertRect_toView(rect, None));
                own.setFrame_display(at, true);
            } else {
                term.setFrame(rect);
            }
            Ok(())
        })
    }
    pub fn show(app: &AppHandle, window: bool, on: bool) -> tauri::Result<()> {
        on_main(app, move |app| {
            let Some(t) = view(app, "terminal") else { return Ok(()) };
            let (term, own) = native(&t)?;
            if !window { term.setHidden(!on); return Ok(()); }
            let (_, main) = native(&view(app, "main").unwrap())?;
            if on { unsafe { main.addChildWindow_ordered(&own, objc2_app_kit::NSWindowOrderingMode::Above) } } else { own.orderOut(None) }
            Ok(())
        })
    }
    /// What an input method does, without one: a word that is still being made, then the finished one.
    pub fn compose(app: &AppHandle) -> tauri::Result<()> {
        for (text, done) in [("n", false), ("ni", false), ("ni h", false), ("ni hao", false), ("你好", true), ("e", false), ("é", true)] {
            on_main(app, move |app| {
                let (term, _) = native(&view(app, "terminal").unwrap())?;
                let none = NSRange::new(NSNotFound as usize, 0);
                let s = NSString::from_str(text);
                let o: &AnyObject = &s;
                unsafe {
                    if done { let _: () = msg_send![&*term, insertText: o, replacementRange: none]; }
                    else { let _: () = msg_send![&*term, setMarkedText: o, selectedRange: NSRange::new(s.length(), 0), replacementRange: none]; }
                }
                Ok(())
            })?;
            thread::sleep(Duration::from_millis(400));
        }
        Ok(())
    }
}

fn run(invoke: Invoke<Wry>) -> bool {
    let (label, name) = (invoke.message.webview_ref().label().to_string(), invoke.message.command().to_string());
    if name.starts_with("term_start") || name == "review" {
        say(&format!("Rust sees {name} from the page {label}, window {}", invoke.message.webview_ref().window().label()));
    }
    if !may_use(&label, &name) {
        say(&format!("refused: {name} from {label}"));
        return false;
    }
    let handler: fn(Invoke<Wry>) -> bool = tauri::generate_handler![
        review, open_panel, place, show_panel, close_panel, focus_on, note, term_start, term_write, term_size, term_took, term_close, sift_key
    ];
    handler(invoke)
}

/// Does what the script writes in /tmp/trial-do.
fn obey(app: AppHandle) {
    loop {
        thread::sleep(Duration::from_millis(60));
        let Ok(line) = std::fs::read_to_string("/tmp/trial-do") else { continue };
        let _ = std::fs::remove_file("/tmp/trial-do");
        let line = line.trim();
        let (who, what) = line.split_once(' ').unwrap_or((line, ""));
        say(&format!("> {line}"));
        let done: Result<(), String> = match who {
            "main" | "terminal" => match view(&app, who) {
                Some(v) => v.eval(what).map_err(|e| e.to_string()),
                None => Err("no such page".into()),
            },
            "full" => view(&app, "main").unwrap().window().set_fullscreen(what == "on").map_err(|e| e.to_string()),
            "at" => {
                let n: Vec<f64> = what.split(' ').filter_map(|n| n.parse().ok()).collect();
                view(&app, "main").unwrap().window().set_position(LogicalPosition::new(n[0], n[1])).map_err(|e| e.to_string())
            }
            "front" => view(&app, "main").unwrap().window().set_focus().map_err(|e| e.to_string()),
            #[cfg(target_os = "macos")]
            "compose" => mac::compose(&app).map_err(|e| e.to_string()),
            _ => Err("what?".into()),
        };
        if done.is_err() { say(&format!("{done:?}")); }
    }
}

fn main() {
    tauri::Builder::default()
        .manage(Terms::default())
        .register_uri_scheme_protocol("terminal", |ctx, request| {
            let path = request.uri().path().trim_start_matches('/').to_string();
            let found = ctx.app_handle().asset_resolver().get(path);
            let mut r = tauri::http::Response::builder();
            match found {
                Some(a) => {
                    r = r.header("Content-Type", a.mime_type);
                    if let Some(csp) = a.csp_header { r = r.header("Content-Security-Policy", csp); }
                    r.body(a.bytes).unwrap()
                }
                None => r.status(404).body(vec![]).unwrap(),
            }
        })
        .invoke_handler(run)
        .on_window_event(|w, e| if let tauri::WindowEvent::Focused(on) = e { say(&format!("window {} focused {on}", w.label())) })
        .setup(|app| {
            let h = app.handle().clone();
            thread::spawn(move || obey(h));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("no app")
        .run(|app, e| if let tauri::RunEvent::Exit = e { end(app) });
}
