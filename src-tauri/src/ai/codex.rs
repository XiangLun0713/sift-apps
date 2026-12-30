//! Codex, through your own Codex: how it is started without tools, and what it answers.

use super::{Can, Id, Question, Service, Work, run, services};
use serde_json::{Value, json};
use std::{path::PathBuf, process::Command};

/// What it could do besides answering. With the shell gone it cannot read a folder either, so it only gets questions
/// that hold all they need. Its sandbox is read-only on top of this.
const OFF: [&str; 12] = [
    "shell_tool",
    "unified_exec",
    "view_image",
    "hooks",
    "apps",
    "plugins",
    "image_generation",
    "goals",
    "browser_use",
    "computer_use",
    "sleep_tool",
    "multi_agent",
];

#[derive(Clone, Default)]
pub struct Codex {
    pub named: Option<String>,
    /// Another program in its place, for the tests.
    pub program: Option<PathBuf>,
}

fn effort(work: Work) -> &'static str {
    match work {
        Work::Draft | Work::Verify => "high",
        _ => "medium",
    }
}

/// It tells what happens as one JSON object on each line. The last message is the answer.
fn read(out: &[u8]) -> Result<String, String> {
    let (mut said, mut wrong) = (None, None);
    for line in String::from_utf8_lossy(out).lines() {
        let v: Value = serde_json::from_str(line).unwrap_or_default();
        match v["type"].as_str() {
            Some("item.completed") if v["item"]["type"] == "agent_message" => {
                said = v["item"]["text"].as_str().map(str::to_string);
            }
            Some("turn.failed") => wrong = v["error"]["message"].as_str().map(run::short),
            _ => {}
        }
    }
    match wrong {
        Some(wrong) => Err(wrong),
        None => said.ok_or("Codex gave no answer".into()),
    }
}

impl Service for Codex {
    fn name(&self) -> &'static str {
        services::name(Id::Codex)
    }

    fn can(&self) -> Can {
        Can {
            form: true,
            folder: false,
            locked: true,
        }
    }

    fn model(&self, _: Work) -> String {
        self.named.clone().unwrap_or_default()
    }

    fn answer(&self, question: &Question) -> Result<Value, String> {
        let desk = run::Desk::new()?;
        let system = desk.put("system.md", question.system)?;
        let form = desk.put("form.json", question.form)?;
        let program = self.program.clone();
        let mut command = Command::new(program.map_or_else(|| services::program(Id::Codex), Ok)?);
        services::with_path(&mut command)
            .current_dir(desk.empty())
            .args(["exec", "--json", "--ephemeral", "--skip-git-repo-check"])
            .args(["--ignore-user-config", "--ignore-rules"])
            .args(["--sandbox", "read-only", "--web-search", "disabled"])
            .args(["--no-subagents", "--no-read-memories"])
            .args(OFF.iter().flat_map(|what| ["--disable", what]))
            .args(["--effort", effort(question.work)]);
        if let Some(model) = &self.named {
            command.args(["--model", model]);
        }
        // A JSON string is a TOML string too.
        let system = json!(system.to_string_lossy());
        command
            .args(["-c", &format!("model_instructions_file={system}")])
            .arg("--output-schema")
            .arg(form)
            .arg("-");
        let out = run::run(&mut command, question.text, self.name())?;
        let said = run::in_form(&read(&out)?, question, self.name())?;
        // It counts tokens and names no price.
        Ok(json!({ "said": said, "usd": null }))
    }
}

#[cfg(test)]
mod tests {
    use super::super::{
        locks::{self, Shown},
        testing::Start,
    };
    use super::*;

    fn pair(s: &Start, flag: &str, value: &str) -> bool {
        s.args.windows(2).any(|w| w[0] == flag && w[1] == value)
    }
    fn off(s: &Start, all: &[&str]) -> bool {
        all.iter().all(|what| pair(s, "--disable", what))
            && !s
                .args
                .iter()
                .any(|a| a == "--enable" || a.contains("dangerously"))
    }
    fn closed(s: &Start) -> bool {
        pair(s, "--sandbox", "read-only")
    }
    const SHOWN: Shown = Shown {
        no_commands: |s| closed(s) && off(s, &["shell_tool", "unified_exec", "hooks"]),
        no_network: |s| {
            pair(s, "--web-search", "disabled")
                && off(s, &["shell_tool", "browser_use", "computer_use", "apps"])
        },
        no_servers: |s| s.args.iter().any(|a| a == "--ignore-user-config") && off(s, &["plugins"]),
        no_settings: |s| s.args.iter().any(|a| a == "--ignore-rules") && s.seen.is_empty(),
        nothing_outside: |s| off(s, &["shell_tool", "view_image"]) && !pair(s, "--add-dir", "/"),
    };
    const ANSWER: &str = r#"{"type":"thread.started","thread_id":"1"}
{"type":"item.completed","item":{"type":"agent_message","text":"{\"a\":1}"}}
{"type":"turn.completed","usage":{}}"#;

    fn at(program: PathBuf) -> Codex {
        Codex {
            program: Some(program),
            ..Codex::default()
        }
    }

    #[test]
    fn every_lock_holds() {
        locks::hold(at, ANSWER, &SHOWN);
    }

    #[test]
    fn a_lock_that_is_taken_out_is_seen() {
        for (gone, long) in [
            ("--sandbox", 2),
            ("--web-search", 2),
            ("--ignore-user-config", 1),
            ("--ignore-rules", 1),
            ("shell_tool", 1),
            ("view_image", 1),
            ("hooks", 1),
        ] {
            let broken = locks::broken_without(at, ANSWER, &SHOWN, false, |args| {
                let i = args.iter().position(|a| a == gone).unwrap();
                args.drain(i..i + long);
            });
            assert!(!broken.is_empty(), "nobody misses {gone}");
        }
    }

    #[test]
    fn a_failure_looks_like_one() {
        assert_eq!(read(ANSWER.as_bytes()), Ok("{\"a\":1}".into()));
        assert_eq!(read(b""), Err("Codex gave no answer".into()));
        let limit = br#"{"type":"turn.failed","error":{"message":"You reached your limit"}}"#;
        assert_eq!(read(limit), Err("You reached your limit".into()));
    }
}
