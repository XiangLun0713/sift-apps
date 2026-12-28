//! Sending something of yours in. It becomes an issue that everyone can read, so Rust looks at the last text itself,
//! right before it leaves, whatever the window has shown.

use super::{names::Names, names::SIFT, secrets};
use crate::{
    app::{config, log},
    config::Config,
    feature, github,
    store::Store,
};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Serialize;
use serde_json::{Value, json};
use std::{io::ErrorKind, path::Path};
use tauri::{AppHandle, State};

feature![may_send, look_over, send_in];

/// Only an administrator can write here, so a company can turn sending off for a Mac: `{ "sendToMarketplace": false }`.
const COMPANY: &str = "/Library/Application Support/Sift/company.json";
/// 40 KB of files, and the words around them.
const MOST: usize = 44 << 10;
const NOT_ON: &str = "Sending in is off. Turn it on in Settings, Marketplace.";
const LOCKED: &str = "Your company turned sending in off for this Mac.";

/// Whether the company allows it. A file that is there and cannot be read says no.
fn allows(file: &Path) -> bool {
    // Asked about the link itself, so one that leads nowhere counts as there.
    if (file.symlink_metadata()).is_err_and(|e| e.kind() == ErrorKind::NotFound) {
        return true;
    }
    let said = std::fs::read(file).ok();
    match said.and_then(|text| serde_json::from_slice::<Value>(&text).ok()) {
        Some(Value::Object(all)) => {
            (all.get("sendToMarketplace")).is_none_or(|v| v == &json!(true))
        }
        _ => false,
    }
}

/// Why nothing can be sent now, or nothing.
fn refusal(config: &Config, company: &Path) -> Option<&'static str> {
    if !allows(company) {
        Some(LOCKED)
    } else if !config.send {
        Some(NOT_ON)
    } else {
        None
    }
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Finding {
    /// Counted from 1. The title is 0.
    line: usize,
    /// What it is, such as “acme”, an owner.
    what: String,
}

/// What stands in the code of a layout, a look or a pet. Names in there would be as public as any other.
pub fn inside(word: &str) -> Option<String> {
    let code = ["layout1-", "theme1-", "pet1-"]
        .iter()
        .find_map(|start| word.strip_prefix(start))?;
    String::from_utf8(STANDARD.decode(code).ok()?).ok()
}

/// Everything that must not leave, with its line.
fn look(names: &Names, title: &str, body: &str) -> Vec<Finding> {
    let lines: Vec<&str> = std::iter::once(title).chain(body.lines()).collect();
    let mut all = Vec::new();
    for (line, text) in lines.iter().enumerate() {
        let mut add = |what| all.push(Finding { line, what });
        for what in secrets::found(&lines, line) {
            add(format!("This looks like {what}"));
        }
        let hidden: Vec<String> = text.split_whitespace().filter_map(inside).collect();
        for part in hidden.iter().map(String::as_str).chain([*text]) {
            for (name, what) in names.found(part) {
                add(format!("“{name}” is {what} you work with in Sift"));
            }
        }
        for part in &hidden {
            for what in secrets::found(&[part], 0) {
                add(format!("Inside this code is what looks like {what}"));
            }
        }
    }
    all
}

/// All that has to be true, in the moment of sending.
fn ready(
    config: &Config,
    company: &Path,
    names: &Names,
    title: &str,
    body: &str,
) -> Result<(), String> {
    if let Some(why) = refusal(config, company) {
        return Err(why.into());
    }
    if title.trim().is_empty() || title.contains(['\n', '\r']) || body.trim().is_empty() {
        return Err("There is nothing to send".into());
    }
    if title.len() + body.len() > MOST {
        return Err("It is larger than 40 KB".into());
    }
    match look(names, title, body).first() {
        Some(Finding { line, what }) => Err(format!("Nothing was sent. Line {line}: {what}.")),
        None => Ok(()),
    }
}

/// Why sending is not possible, or null when it is. `locked` means that your own switch changes nothing.
#[derive(Serialize)]
pub struct MaySend {
    on: bool,
    locked: bool,
}

#[tauri::command(async)]
fn may_send(app: AppHandle) -> Result<MaySend, String> {
    let locked = !allows(Path::new(COMPANY));
    Ok(MaySend {
        on: !locked && config(&app)?.send,
        locked,
    })
}

/// What would keep this text here. It is asked before you press Send, so that you can change it.
#[tauri::command(async)]
fn look_over(
    app: AppHandle,
    store: State<'_, Store>,
    title: String,
    body: String,
) -> Result<Vec<Finding>, String> {
    Ok(look(&Names::of(&store, &config(&app)?)?, &title, &body))
}

/// Opens the issue, and gives its address.
#[tauri::command(async)]
fn send_in(
    app: AppHandle,
    store: State<'_, Store>,
    title: String,
    body: String,
) -> Result<String, String> {
    let config = config(&app)?;
    let names = Names::of(&store, &config)?;
    ready(&config, Path::new(COMPANY), &names, &title, &body)?;
    let url = format!("repos/{}/{}/issues", SIFT.0, SIFT.1);
    let said = github::answer(
        &["api", &url, "--method", "POST", "--input", "-"],
        &json!({ "title": title, "body": body }),
    )?;
    log(&app, "sent something in to the marketplace");
    let issue: Value = serde_json::from_str(&said).map_err(|e| e.to_string())?;
    Ok(issue["html_url"].as_str().unwrap_or_default().into())
}

#[cfg(test)]
#[path = "send_tests.rs"]
mod tests;
