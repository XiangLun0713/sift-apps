//! Every AI service Sift knows, by its name. What is a service's own is in its file.

use super::{Id, Service, claude::Claude, codex::Codex, gemini::Gemini, grok::Grok};
use std::{path::PathBuf, process::Command};

/// The service, with the model you named for it.
pub(super) fn of(id: Id, model: Option<String>) -> Box<dyn Service> {
    match id {
        Id::Claude => Box::new(Claude {
            named: model,
            ..Claude::default()
        }),
        Id::Codex => Box::new(Codex {
            named: model,
            ..Codex::default()
        }),
        Id::Gemini => Box::new(Gemini {
            named: model,
            ..Gemini::default()
        }),
        Id::Grok => Box::new(Grok {
            named: model,
            ..Grok::default()
        }),
    }
}

pub fn name(id: Id) -> &'static str {
    match id {
        Id::Claude => "Claude",
        Id::Codex => "Codex",
        Id::Gemini => "Gemini",
        Id::Grok => "Grok",
    }
}

/// What its stored answers start with. Claude's have nothing, because they are from before there was a choice.
pub fn shelf(id: Id) -> &'static str {
    match id {
        Id::Claude => "",
        Id::Codex => "codex:",
        Id::Gemini => "gemini:",
        Id::Grok => "grok:",
    }
}

/// An app started from Finder or at login does not get the shell's PATH.
pub fn program(id: Id) -> Result<PathBuf, String> {
    let home = std::env::var("HOME").map_err(|e| e.to_string())?;
    let (command, own, called) = match id {
        Id::Claude => ("claude", ".claude/local/claude", "Claude Code"),
        Id::Codex => ("codex", ".codex/bin/codex", "Codex"),
        Id::Gemini => ("gemini", ".gemini/bin/gemini", "Gemini CLI"),
        Id::Grok => ("grok", ".grok/bin/grok", "Grok"),
    };
    [
        format!("{home}/.local/bin/{command}"),
        format!("{home}/{own}"),
        format!("/opt/homebrew/bin/{command}"),
        format!("/usr/local/bin/{command}"),
    ]
    .iter()
    .map(PathBuf::from)
    .find(|p| p.exists())
    .ok_or(format!("{called} was not found"))
}

/// What it says its version is, in its own words.
pub fn version(id: Id) -> Option<String> {
    let mut command = Command::new(program(id).ok()?);
    let out = with_path(&mut command).arg("--version").output().ok()?;
    Some(String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Some of them are scripts that look for `node` beside them.
pub fn with_path(command: &mut Command) -> &mut Command {
    let beside = PathBuf::from(command.get_program());
    let beside = beside.parent().map(|p| p.to_string_lossy().into_owned());
    let usual = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";
    command.env("PATH", format!("{}:{usual}", beside.unwrap_or_default()))
}
