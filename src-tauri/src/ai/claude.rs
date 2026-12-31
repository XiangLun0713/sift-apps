//! Claude, through your own Claude Code: where it is, which model does what, how it is started, and what it answers.

use super::{Can, Id, Place, Question, Service, Work, run, services};
use serde_json::{Value, json};
use std::{path::PathBuf, process::Command};

fn model(work: Work) -> &'static str {
    match work {
        Work::Read | Work::Find | Work::Describe => "sonnet",
        Work::Check
        | Work::Question
        | Work::Draft
        | Work::Verify
        | Work::Word
        | Work::Learn
        | Work::Weigh => "opus",
    }
}

fn effort(work: Work) -> &'static str {
    match work {
        Work::Draft | Work::Verify => "high",
        _ => "medium",
    }
}

#[derive(Clone, Default)]
pub struct Claude {
    /// The model you named, for every kind of work.
    pub named: Option<String>,
    /// Another program in its place, for the tests.
    pub program: Option<PathBuf>,
}

impl Service for Claude {
    fn name(&self) -> &'static str {
        services::name(Id::Claude)
    }

    fn can(&self) -> Can {
        Can {
            form: true,
            folder: true,
            locked: true,
        }
    }

    fn model(&self, work: Work) -> String {
        self.named.clone().unwrap_or_else(|| model(work).into())
    }

    /// PR text and code are untrusted, so a call can only read and answer: no commands, no network, no MCP
    /// servers, and none of the settings or instructions that come with the code.
    fn answer(&self, question: &Question) -> Result<Value, String> {
        let program = self.program.clone();
        let mut command = Command::new(program.map_or_else(|| services::program(Id::Claude), Ok)?);
        command.args(["-p", "--effort", effort(question.work)]);
        match question.place {
            Place::Nowhere => {
                // An empty folder, so no project instructions are picked up.
                let folder = std::env::temp_dir().join("sift-claude");
                std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
                command.current_dir(folder);
                command.args(["--tools", "", "--setting-sources", "project"]);
            }
            Place::Code(folder) => {
                command.current_dir(folder);
                command.args(["--tools", "Read,Grep,Glob", "--restricted", "--safe-mode"]);
            }
        }
        command
            .args(["--model", &self.model(question.work)])
            .args(["--strict-mcp-config", "--disable-slash-commands"])
            .arg("--no-session-persistence")
            .args(["--system-prompt", question.system])
            .args(["--json-schema", question.form])
            .args(["--output-format", "json"]);
        let out = run::run(&mut command, question.text, self.name())?;
        let none = "Claude gave no answer";
        let answer: Value = serde_json::from_slice(&out).map_err(|_| none)?;
        if !answer["structured_output"].is_object() {
            return Err(run::short(answer["result"].as_str().unwrap_or(none)));
        }
        Ok(json!({ "said": answer["structured_output"], "usd": answer["total_cost_usd"] }))
    }
}

#[cfg(test)]
mod tests {
    use super::super::{
        locks::{self, Shown},
        testing::{StandIn, Start},
    };
    use super::*;

    fn value<'a>(start: &'a Start, flag: &str) -> Option<&'a str> {
        let mut at = (start.args.iter().enumerate()).filter(|(_, a)| *a == flag);
        // Said twice, one of them would win, and which one is not ours to say.
        let ((i, _), None) = (at.next()?, at.next()) else {
            return None;
        };
        start.args.get(i + 1).map(String::as_str)
    }

    fn has(start: &Start, flags: &[&str]) -> bool {
        flags.iter().all(|f| start.args.iter().any(|a| a == f))
    }

    fn only_reads(start: &Start) -> bool {
        value(start, "--tools").is_some_and(|t| {
            t.split(',')
                .all(|t| ["", "Read", "Grep", "Glob"].contains(&t))
        }) && !(start.args.iter()).any(|a| a.contains("allow") || a.contains("permission"))
    }

    /// How a start of Claude Code shows that each lock is on.
    const SHOWN: Shown = Shown {
        no_commands: only_reads,
        no_network: only_reads,
        no_servers: |s| has(s, &["--strict-mcp-config"]) && !has(s, &["--mcp-config"]),
        no_settings: |s| {
            let none = has(s, &["--restricted", "--safe-mode"])
                || (value(s, "--setting-sources") == Some("project") && s.seen.is_empty());
            none && has(s, &["--disable-slash-commands"]) && !has(s, &["--settings"])
        },
        nothing_outside: |s| {
            (has(s, &["--restricted"]) || value(s, "--tools") == Some(""))
                && !has(s, &["--add-dir"])
        },
    };

    fn at(program: PathBuf) -> Claude {
        Claude {
            program: Some(program),
            ..Claude::default()
        }
    }

    const ANSWER: &str = r#"{"structured_output":{"a":1},"total_cost_usd":0.5}"#;

    #[test]
    fn every_lock_holds() {
        locks::hold(at, ANSWER, &SHOWN);
    }

    #[test]
    fn a_lock_that_is_taken_out_is_seen() {
        let flags = [
            ("--tools", 2),
            ("--strict-mcp-config", 1),
            ("--disable-slash-commands", 1),
        ];
        for (in_code, own) in [
            (false, &[("--setting-sources", 2)][..]),
            (true, &[("--restricted", 1), ("--safe-mode", 1)]),
        ] {
            for (flag, long) in flags.iter().chain(own) {
                let broken = locks::broken_without(at, ANSWER, &SHOWN, in_code, |args| {
                    let i = args.iter().position(|a| a == flag).unwrap();
                    args.drain(i..i + long);
                });
                assert!(!broken.is_empty(), "nobody misses {flag}");
            }
        }
        for more in ["Bash", "WebFetch", "Write"] {
            let broken = locks::broken_without(at, ANSWER, &SHOWN, true, |args| {
                let i = args.iter().position(|a| a == "--tools").unwrap();
                args[i + 1] = format!("Read,{more}");
            });
            assert_eq!(broken, ["no commands", "no network"], "{more}");
        }
    }

    #[test]
    fn a_failure_looks_like_one() {
        let ask = |answer: &str| {
            let program = StandIn::saying(answer);
            let question = Question {
                work: Work::Read,
                place: Place::Nowhere,
                text: "q",
                system: "s",
                form: "{}",
            };
            at(program.program()).answer(&question)
        };
        assert_eq!(ask(""), Err("Claude gave no answer".into()));
        assert_eq!(ask("{}"), Err("Claude gave no answer".into()));
        let limit = r#"{"result":"You reached your limit","total_cost_usd":0}"#;
        assert_eq!(ask(limit), Err("You reached your limit".into()));
        assert_eq!(ask(ANSWER), Ok(json!({ "said": { "a": 1 }, "usd": 0.5 })));
    }
}
