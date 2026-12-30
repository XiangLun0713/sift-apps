//! Grok, through your own Grok: how it is started without tools, and what it answers.

use super::{Can, Id, Question, Service, Work, run, services};
use serde_json::{Value, json};
use std::{path::PathBuf, process::Command};

/// An empty list means every tool to it, and so does a name it does not know. So one harmless tool is named, and then
/// that is taken away too. The last two are how it reaches a server of yours: that may start, but no question gets to it.
const KEEP: &str = "read_file";
const TAKE: &str = "read_file,search_tool,use_tool";
/// It also looks for what you set up for other AIs.
const OFF: [&str; 10] = [
    "GROK_CLAUDE_AGENTS_ENABLED",
    "GROK_CLAUDE_HOOKS_ENABLED",
    "GROK_CLAUDE_MCPS_ENABLED",
    "GROK_CLAUDE_RULES_ENABLED",
    "GROK_CLAUDE_SKILLS_ENABLED",
    "GROK_CURSOR_AGENTS_ENABLED",
    "GROK_CURSOR_HOOKS_ENABLED",
    "GROK_CURSOR_MCPS_ENABLED",
    "GROK_CURSOR_RULES_ENABLED",
    "GROK_CURSOR_SKILLS_ENABLED",
];

#[derive(Clone, Default)]
pub struct Grok {
    pub named: Option<String>,
    /// Another program in its place, for the tests.
    pub program: Option<PathBuf>,
}

impl Service for Grok {
    fn name(&self) -> &'static str {
        services::name(Id::Grok)
    }

    fn can(&self) -> Can {
        Can {
            form: true,
            // It would take the notes for an AI that lie in the code as orders.
            folder: false,
            locked: true,
        }
    }

    fn model(&self, _: Work) -> String {
        self.named.clone().unwrap_or_default()
    }

    fn answer(&self, question: &Question) -> Result<Value, String> {
        let desk = run::Desk::new()?;
        let program = self.program.clone();
        let mut command = Command::new(program.map_or_else(|| services::program(Id::Grok), Ok)?);
        services::with_path(&mut command)
            .current_dir(desk.empty())
            .envs(OFF.map(|name| (name, "0")))
            .env("GROK_MANAGED_MCPS_ENABLED", "0")
            .env("GROK_MEMORY", "0")
            .env("GROK_DISABLE_AUTOUPDATER", "1")
            .args(["--prompt-file", "/dev/stdin", "--verbatim"])
            .args(["--tools", KEEP, "--disallowed-tools", TAKE])
            .args(["--permission-mode", "dontAsk", "--disable-web-search"])
            .args(["--no-subagents", "--no-memory", "--no-plan"])
            .args(["--json-schema", question.form, "--output-format", "json"])
            .arg("--system-prompt-file")
            .arg(desk.put("system.md", question.system)?);
        if let Some(model) = &self.named {
            command.args(["--model", model]);
        }
        let out = run::run(&mut command, question.text, self.name())?;
        let answer: Value = serde_json::from_slice(&out).map_err(|_| "Grok gave no answer")?;
        if answer["type"] == "error" || !answer["structured_output"].is_object() {
            let why = answer["message"].as_str().unwrap_or("Grok gave no answer");
            return Err(run::short(why));
        }
        let said = run::in_form(
            &answer["structured_output"].to_string(),
            question,
            self.name(),
        )?;
        Ok(json!({ "said": said, "usd": answer["total_cost_usd"] }))
    }
}

#[cfg(test)]
mod tests {
    use super::super::{
        locks::{self, Shown},
        testing::{StandIn, Start},
    };
    use super::*;

    fn pair(s: &Start, flag: &str, value: &str) -> bool {
        s.args.windows(2).any(|w| w[0] == flag && w[1] == value)
    }
    fn no_tools(s: &Start) -> bool {
        pair(s, "--tools", KEEP)
            && pair(s, "--disallowed-tools", TAKE)
            && pair(s, "--permission-mode", "dontAsk")
            && s.args.iter().any(|a| a == "--no-subagents")
    }
    const SHOWN: Shown = Shown {
        no_commands: |s| no_tools(s) && s.more.contains("GROK_CLAUDE_HOOKS_ENABLED=0"),
        no_network: |s| no_tools(s) && s.args.iter().any(|a| a == "--disable-web-search"),
        no_servers: |s| no_tools(s) && s.more.contains("GROK_CLAUDE_MCPS_ENABLED=0"),
        no_settings: |s| s.seen.is_empty(),
        nothing_outside: |s| no_tools(s) && !s.args.iter().any(|a| a == "--add-dir"),
    };
    const ANSWER: &str = r#"{"structured_output":{"a":1},"total_cost_usd":0.5}"#;

    fn at(program: PathBuf) -> Grok {
        Grok {
            program: Some(program),
            ..Grok::default()
        }
    }

    #[test]
    fn every_lock_holds() {
        locks::hold(at, ANSWER, &SHOWN);
    }

    #[test]
    fn a_lock_that_is_taken_out_is_seen() {
        for (gone, long) in [
            ("--tools", 2),
            ("--disallowed-tools", 2),
            ("--disable-web-search", 1),
            ("--no-subagents", 1),
        ] {
            let broken = locks::broken_without(at, ANSWER, &SHOWN, false, |args| {
                let i = args.iter().position(|a| a == gone).unwrap();
                args.drain(i..i + long);
            });
            assert!(!broken.is_empty(), "nobody misses {gone}");
        }
    }

    #[test]
    fn an_answer_in_another_form_is_a_failure() {
        let ask = |answer: &str| {
            let program = StandIn::saying(answer);
            let question = Question {
                work: Work::Read,
                place: super::super::Place::Nowhere,
                text: "q",
                system: "s",
                form: r#"{"type":"object","required":["a"]}"#,
            };
            at(program.program()).answer(&question)
        };
        assert_eq!(ask(ANSWER), Ok(json!({ "said": { "a": 1 }, "usd": 0.5 })));
        let other = r#"{"structured_output":{"b":1}}"#;
        assert!(ask(other).unwrap_err().contains("cannot read"));
        assert_eq!(
            ask(r#"{"type":"error","message":"Signed out"}"#),
            Err("Signed out".into())
        );
    }
}
