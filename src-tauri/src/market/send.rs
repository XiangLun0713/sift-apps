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

/// Shorter than this it holds no name with the words around it, and is a word such as `h1-title`.
const SHORTEST: usize = 16;
/// A workspace holds a layout and pets, each a code of its own. Nothing of Sift goes deeper than that.
const DEEPEST: usize = 4;

/// The codes in a text, such as `layout1-…`: small letters, a number, a line and base64. Any name counts, so that a new
/// kind of code is opened from its first day. Each comes with where it stands.
fn codes(text: &str) -> Vec<(std::ops::Range<usize>, &str)> {
    let of_code = |c: char| c.is_ascii_alphanumeric() || "+/=".contains(c);
    let mut all = Vec::new();
    let mut from = 0;
    for (line, _) in text.match_indices('-') {
        let name = text[from..line].trim_end_matches(|c: char| c.is_ascii_digit());
        let letters = name.trim_end_matches(|c: char| c.is_ascii_lowercase());
        let is_code = from + name.len() < line && letters.len() < name.len();
        let rest = &text[line + 1..];
        let end = line + 1 + rest.find(|c| !of_code(c)).unwrap_or(rest.len());
        if is_code && end - line > SHORTEST {
            all.push((from + letters.len()..end, &text[line + 1..end]));
            from = end;
        } else {
            from = line + 1;
        }
    }
    all
}

/// The text without its codes. They are long and random, and are read by themselves.
pub fn without_codes(text: &str) -> String {
    let mut left = String::new();
    let mut from = 0;
    for (at, _) in codes(text) {
        left += &text[from..at.start];
        left.push(' ');
        from = at.end;
    }
    left + &text[from..]
}

/// What stands in the codes of a text, and in the codes in there. Names in them would be as public as any other. False
/// when one of them cannot be opened, because nobody can say then what is in it.
fn opened(text: &str, depth: usize, all: &mut Vec<String>) -> bool {
    let mut each = true;
    for (_, code) in codes(text) {
        let inside = (STANDARD.decode(code).ok()).and_then(|bytes| String::from_utf8(bytes).ok());
        each &= match inside {
            Some(inside) if depth > 0 => {
                let rest = opened(&inside, depth - 1, all);
                all.push(inside);
                rest
            }
            _ => false,
        };
    }
    each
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
        let mut hidden = Vec::new();
        if !opened(text, DEEPEST, &mut hidden) {
            add(
                "There is a code here that Sift can't open, so it can't look for names in it"
                    .into(),
            );
        }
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
