//! Reviews that Claude drafts, and the tone it drafts them in.

use crate::{
    ai::{Job, halt},
    app::{code_folder, config, log, may_read, ours},
    claude, code,
    commands::judgement::your_taste,
    draft, feature, github,
    pr::PrRef,
    store::Store,
    tone,
};
use serde_json::{Value, json};
use std::{fs::OpenOptions, io::Write, time::Instant};
use tauri::{AppHandle, Emitter, Manager};

feature![
    draft_review,
    recheck,
    stop_draft,
    learn,
    learn_from_past,
    open_tone
];

/// Outside the project, because it quotes real reviews.
fn tone_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    let file = dir.join("tone.md");
    if !file.exists() {
        std::fs::write(&file, tone::START).map_err(|e| e.to_string())?;
    }
    Ok(file)
}

/// Runs one step of drafting with everything it needs, and tells the interface how far it is.
fn at_desk<T>(
    app: &AppHandle,
    run: &str,
    pr: &Value,
    work: impl FnOnce(&draft::Desk, &str, &dyn Fn(&str)) -> Result<T, String>,
) -> Result<T, String> {
    // Around everything, because finding the files can already take a while.
    halt::can_stop(run, || at_desk_now(app, run, pr, work))
}
fn at_desk_now<T>(
    app: &AppHandle,
    run: &str,
    pr: &Value,
    work: impl FnOnce(&draft::Desk, &str, &dyn Fn(&str)) -> Result<T, String>,
) -> Result<T, String> {
    may_read(app, pr, Job::Review)?;
    let store = app.state::<Store>();
    let files = github::files(&store, pr)?;
    let tone = std::fs::read_to_string(tone_file(app)?).map_err(|e| e.to_string())?;
    let taste = your_taste(app)?;
    let root = code_folder(app)?;
    let desk = draft::Desk {
        store: &store,
        trees: &app.state::<code::Trees>(),
        root: &root,
        tone: &tone,
        taste: &taste,
    };
    let name = claude::name(pr);
    let tell = |step: &str| {
        let _ = app.emit(
            "drafting",
            json!({ "run": run, "name": name, "step": step }),
        );
    };
    let started = Instant::now();
    let done = halt::check().and_then(|()| work(&desk, &files, &tell));
    let how = done.as_ref().map(|_| "done").map_err(String::clone);
    log(
        app,
        &format!(
            "draft of {name} in {}s: {how:?}",
            started.elapsed().as_secs()
        ),
    );
    done
}

#[tauri::command(async)]
fn draft_review(app: AppHandle, pr: Value, run: String) -> Result<Value, String> {
    at_desk(&app, &run, &pr, |desk, files, tell| {
        draft::draft(desk, &pr, files, tell).map(|(d, _)| d)
    })
}

#[tauri::command(async)]
fn recheck(
    app: AppHandle,
    pr: Value,
    run: String,
    comments: Vec<draft::Comment>,
) -> Result<Value, String> {
    at_desk(&app, &run, &pr, |desk, files, tell| {
        draft::again(desk, &pr, files, &comments, tell)
    })
}

/// Stops a draft, or the second look at one. The interface has let go of it already.
#[tauri::command(async)]
fn stop_draft(app: AppHandle, pr: Value, run: String) -> Result<(), String> {
    ours(&app, &PrRef::of(&pr))?;
    halt::stop(&run);
    Ok(())
}

/// Adds what you changed in a draft to the end of the tone file.
#[tauri::command(async)]
fn learn(app: AppHandle, lessons: Vec<String>) -> Result<(), String> {
    let mut file = OpenOptions::new()
        .append(true)
        .open(tone_file(&app)?)
        .map_err(|e| e.to_string())?;
    for l in lessons {
        let line: String = l
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(700)
            .collect();
        writeln!(file, "- {line}").map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command(async)]
fn learn_from_past(app: AppHandle) -> Result<usize, String> {
    let c = config(&app)?;
    let done = tone::learn(&tone_file(&app)?, &c);
    log(&app, &format!("learnt from past comments: {done:?}"));
    done
}

#[tauri::command(async)]
fn open_tone(app: AppHandle) -> Result<(), String> {
    let file = tone_file(&app)?;
    let opened = std::process::Command::new("/usr/bin/open")
        .arg("-t")
        .arg(file)
        .status();
    opened.map(|_| ()).map_err(|e| e.to_string())
}
