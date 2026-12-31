//! Whether each service is on this Mac and signed in. It is looked up, and nothing is asked of the service.

use super::{Id, chosen::EVERY, services};
use crate::setup::Tool;
use serde::Serialize;
use serde_json::Value;
use std::{path::PathBuf, process::Command, thread};

#[derive(Serialize)]
pub struct State {
    id: Id,
    state: Tool,
}

/// `claude auth status` answers in JSON, also when you are signed out.
fn says_in(answer: &[u8]) -> Tool {
    let v: Value = serde_json::from_slice(answer).unwrap_or_default();
    match v["loggedIn"].as_bool() {
        Some(false) => Tool::Out,
        // An older version without this command can still work, and a real problem shows on first use.
        _ => Tool::Ready,
    }
}

/// Where these two keep that you signed in. They have no command that says it.
fn has(file: &str, tells: impl Fn(&str) -> bool) -> Tool {
    let home = PathBuf::from(std::env::var_os("HOME").unwrap_or_default());
    match std::fs::read_to_string(home.join(file)) {
        Ok(text) if tells(&text) => Tool::Ready,
        _ => Tool::Out,
    }
}

pub fn of(id: Id) -> Tool {
    let Ok(program) = services::program(id) else {
        return Tool::Missing;
    };
    let mut command = Command::new(program);
    let command = services::with_path(&mut command);
    match id {
        Id::Claude => match command.args(["auth", "status"]).output() {
            Ok(out) => says_in(&out.stdout),
            Err(_) => Tool::Missing,
        },
        Id::Codex => match command.args(["login", "status"]).output() {
            Ok(out) if out.status.success() => Tool::Ready,
            Ok(_) => Tool::Out,
            Err(_) => Tool::Missing,
        },
        Id::Gemini => has(".gemini/settings.json", |t| t.contains("\"selectedType\"")),
        Id::Grok => has(".grok/auth.json", |t| t.trim().len() > 2),
    }
}

/// Each starts a program, so they are looked at side by side.
pub fn all() -> Vec<State> {
    let looks = EVERY.map(|id| (id, thread::spawn(move || of(id))));
    (looks.into_iter())
        .map(|(id, look)| State {
            id,
            state: look.join().unwrap_or(Tool::Missing),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_clear_no_counts_as_signed_out() {
        assert_eq!(says_in(br#"{"loggedIn":false}"#), Tool::Out);
        assert_eq!(says_in(br#"{"loggedIn":true}"#), Tool::Ready);
        assert_eq!(says_in(b"unknown command"), Tool::Ready);
    }
}
