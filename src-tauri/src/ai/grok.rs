//! Grok, through your own Grok: how it is started without tools, and what it answers.

use super::{Can, Id, Question, Service, Work, run, services};
use serde_json::{Value, json};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

/// An empty list means every tool to it, and so does a name it does not know. So one harmless tool is named, and then
/// that is taken away too. The last two are how it reaches a server of yours: that may start, but no question gets to it.
const KEEP: &str = "read_file";
const TAKE: &str = "read_file,search_tool,use_tool";
/// It also looks for what you set up for other AIs.
const OFF: [&str; 15] = [
    "GROK_CLAUDE_AGENTS_ENABLED",
    "GROK_CLAUDE_HOOKS_ENABLED",
    "GROK_CLAUDE_MCPS_ENABLED",
    "GROK_CLAUDE_RULES_ENABLED",
    "GROK_CLAUDE_SKILLS_ENABLED",
    "GROK_CODEX_AGENTS_ENABLED",
    "GROK_CODEX_HOOKS_ENABLED",
    "GROK_CODEX_MCPS_ENABLED",
    "GROK_CODEX_RULES_ENABLED",
    "GROK_CODEX_SKILLS_ENABLED",
    "GROK_CURSOR_AGENTS_ENABLED",
    "GROK_CURSOR_HOOKS_ENABLED",
    "GROK_CURSOR_MCPS_ENABLED",
    "GROK_CURSOR_RULES_ENABLED",
    "GROK_CURSOR_SKILLS_ENABLED",
];

/// A hook of yours is a command that runs on each question and can read it. Grok has no way to leave them out for one
/// question, so with one it is not asked. What a company sets for the whole Mac is not looked at.
fn no_hooks(home: &Path) -> Result<(), String> {
    let text = |file: &str| fs::read_to_string(home.join(file)).unwrap_or_default();
    let in_settings = ["config.toml", "managed_config.toml", "requirements.toml"]
        .into_iter()
        .any(|file| {
            (text(file).lines()).any(|l| {
                l.trim_start_matches([' ', '\t', '[', '"'])
                    .starts_with("hooks")
            })
        });
    let of_plugins = ["plugins", "installed-plugins"]
        .into_iter()
        .any(|folder| run::holds(&home.join(folder), 5, &|f| f.ends_with("hooks.json")));
    if run::holds(&home.join("hooks"), 1, &|f| run::ends_in(f, "json"))
        || !text("hooks-paths").trim().is_empty()
        || in_settings
        || of_plugins
    {
        return Err("Grok would run your own hooks on this, so it was not asked. Take them out of ~/.grok to use it here".into());
    }
    Ok(())
}

fn home() -> PathBuf {
    std::env::var_os("GROK_HOME").map_or_else(
        || PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".grok"),
        PathBuf::from,
    )
}

#[derive(Clone, Default)]
pub struct Grok {
    pub named: Option<String>,
    /// Another program in its place, for the tests.
    pub program: Option<PathBuf>,
    /// Another folder than `~/.grok`, for the tests.
    pub home: Option<PathBuf>,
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
        no_hooks(&self.home.clone().unwrap_or_else(home))?;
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
        no_commands: |s| no_tools(s) && OFF.iter().all(|off| s.more.contains(&format!("{off}=0"))),
        no_network: |s| no_tools(s) && s.args.iter().any(|a| a == "--disable-web-search"),
        no_servers: |s| no_tools(s) && s.more.contains("GROK_CLAUDE_MCPS_ENABLED=0"),
        no_settings: |s| s.seen.is_empty(),
        nothing_outside: |s| no_tools(s) && !s.args.iter().any(|a| a == "--add-dir"),
    };
    const ANSWER: &str = r#"{"structured_output":{"a":1},"total_cost_usd":0.5}"#;

    fn at(program: PathBuf) -> Grok {
        Grok {
            home: Some(program.with_file_name("none")),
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
    fn with_a_hook_of_yours_it_is_not_asked() {
        for (file, text) in [
            ("hooks/log.json", "{}"),
            ("hooks-paths", "/somewhere/hooks\n"),
            ("config.toml", "[ui]\n[[hooks.UserPromptSubmit]]\n"),
            ("installed-plugins/shop/one/hooks/hooks.json", "{}"),
        ] {
            let program = StandIn::saying(ANSWER);
            let home = program.folder.join("home");
            fs::create_dir_all(home.join(file).parent().unwrap()).unwrap();
            fs::write(home.join("config.toml"), "[ui]\ntheme = \"hooks\"\n").unwrap();
            fs::write(home.join("hooks-paths"), "").unwrap();
            assert_eq!(no_hooks(&home), Ok(()));
            fs::write(home.join(file), text).unwrap();
            let grok = Grok {
                home: Some(home),
                ..at(program.program())
            };
            let question = Question {
                work: Work::Read,
                place: super::super::Place::Nowhere,
                text: "q",
                system: "s",
                form: "{}",
            };
            let why = grok.answer(&question).unwrap_err();
            assert!(why.contains("hooks"), "{file}: {why}");
            assert!(program.starts().is_empty(), "{file}");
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
