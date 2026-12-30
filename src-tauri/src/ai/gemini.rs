//! Gemini, through your own Gemini CLI: how it is started without tools, and what it answers.

use super::{Can, Id, Question, Service, Work, run, services};
use serde_json::{Value, json};
use std::{
    path::{Path, PathBuf},
    process::Command,
};

/// Takes every tool away, also those of a server or an extension. The model does not even see them. Without this file it
/// would have a web search, so nothing is asked when it cannot be written.
const POLICY: &str = "[[rule]]\ntoolName = \"*\"\ndecision = \"deny\"\npriority = 999\n";
/// Wins over your own settings, for this question only.
const SETTINGS: &str = r#"{
  "hooksConfig": { "enabled": false },
  "skills": { "enabled": false },
  "general": { "enableAutoUpdate": false }
}"#;
/// Where a company keeps its own rules for it.
const COMPANY: &str = "/Library/Application Support/GeminiCli";

/// With rules of a company it drops the one above without a word, and Sift's settings would take the place of the
/// company's. Neither may happen, so then it is not asked.
fn no_rules_of_a_company(company: &Path) -> Result<(), String> {
    let policies = match company.join("policies").read_dir() {
        Ok(all) => all.flatten().any(|f| run::ends_in(&f.path(), "toml")),
        Err(e) => e.kind() != std::io::ErrorKind::NotFound,
    };
    if policies || company.join("settings.json").exists() {
        return Err("Your company has its own rules for Gemini CLI. Sift cannot keep it to reading beside those, so it was not asked".into());
    }
    Ok(())
}

#[derive(Clone, Default)]
pub struct Gemini {
    pub named: Option<String>,
    /// Another program in its place, for the tests.
    pub program: Option<PathBuf>,
    /// Another folder for the rules of a company, for the tests.
    pub company: Option<PathBuf>,
}

fn model(work: Work) -> &'static str {
    match work {
        Work::Read | Work::Find | Work::Describe => "flash",
        _ => "pro",
    }
}

/// It has no way to fix the form of an answer, so it is told, and Sift looks at what comes.
fn told(question: &Question) -> String {
    format!(
        "{}\n\nAnswer with one JSON object and nothing else. It must fit this JSON schema:\n{}",
        question.system, question.form
    )
}

fn read(out: &[u8]) -> Result<String, String> {
    let text = String::from_utf8_lossy(out);
    // It can say something before its answer.
    let answer: Value = (text.find('{'))
        .and_then(|i| serde_json::from_str(&text[i..]).ok())
        .unwrap_or_default();
    match answer["response"].as_str() {
        Some(said) => Ok(said.into()),
        None => Err(answer["error"]["message"]
            .as_str()
            .map_or("Gemini gave no answer".into(), run::short)),
    }
}

impl Service for Gemini {
    fn name(&self) -> &'static str {
        services::name(Id::Gemini)
    }

    fn can(&self) -> Can {
        Can {
            form: true,
            // It would take the notes for an AI that lie in the code as orders.
            folder: false,
            locked: true,
        }
    }

    fn model(&self, work: Work) -> String {
        self.named.clone().unwrap_or_else(|| model(work).into())
    }

    fn answer(&self, question: &Question) -> Result<Value, String> {
        no_rules_of_a_company(self.company.as_deref().unwrap_or(Path::new(COMPANY)))?;
        let desk = run::Desk::new()?;
        let program = self.program.clone();
        let mut command = Command::new(program.map_or_else(|| services::program(Id::Gemini), Ok)?);
        services::with_path(&mut command)
            .current_dir(desk.empty())
            // After a failure it leaves a report with the question there, so that has to go with the rest.
            .env("TMPDIR", desk.folder())
            .env("GEMINI_SYSTEM_MD", desk.put("system.md", &told(question))?)
            .env(
                "GEMINI_CLI_SYSTEM_SETTINGS_PATH",
                desk.put("settings.json", SETTINGS)?,
            )
            .args(["--model", &self.model(question.work)])
            .args(["--output-format", "json", "--skip-trust"])
            .args(["--extensions", "none"])
            .args(["--allowed-mcp-server-names", "none"])
            .arg("--admin-policy")
            .arg(desk.put("policy.toml", POLICY)?);
        let out = run::run(&mut command, question.text, self.name())?;
        let said = run::in_form(&read(&out)?, question, self.name())?;
        Ok(json!({ "said": said, "usd": null }))
    }
}

#[cfg(test)]
mod tests {
    use super::super::{
        locks::{self, Shown},
        testing::{StandIn, Start},
    };
    use super::*;
    use std::fs;

    fn pair(s: &Start, flag: &str, value: &str) -> bool {
        s.args.windows(2).any(|w| w[0] == flag && w[1] == value)
    }
    fn no_tools(s: &Start) -> bool {
        s.args.iter().any(|a| a == "--admin-policy")
            && s.more.contains(POLICY)
            && !(s.args.iter()).any(|a| a.contains("yolo") || a.contains("allowed-tools"))
    }
    const SHOWN: Shown = Shown {
        no_commands: |s| no_tools(s) && s.more.contains("\"hooksConfig\": { \"enabled\": false }"),
        no_network: no_tools,
        no_servers: |s| {
            pair(s, "--allowed-mcp-server-names", "none") && pair(s, "--extensions", "none")
        },
        no_settings: |s| s.seen.is_empty(),
        nothing_outside: |s| no_tools(s) && !s.args.iter().any(|a| a.contains("include-dir")),
    };
    const ANSWER: &str = "[STARTUP] slow\n{\"response\":\"```json\\n{\\\"a\\\":1}\\n```\"}";

    fn at(program: PathBuf) -> Gemini {
        Gemini {
            company: Some(program.with_file_name("none")),
            program: Some(program),
            ..Gemini::default()
        }
    }

    #[test]
    fn every_lock_holds() {
        locks::hold(at, ANSWER, &SHOWN);
    }

    #[test]
    fn a_lock_that_is_taken_out_is_seen() {
        for gone in [
            "--admin-policy",
            "--extensions",
            "--allowed-mcp-server-names",
        ] {
            let broken = locks::broken_without(at, ANSWER, &SHOWN, false, |args| {
                let i = args.iter().position(|a| a == gone).unwrap();
                args.drain(i..i + 2);
            });
            assert!(!broken.is_empty(), "nobody misses {gone}");
        }
    }

    #[test]
    fn beside_the_rules_of_a_company_it_is_not_asked() {
        for file in ["policies/own.toml", "settings.json"] {
            let program = StandIn::saying(ANSWER);
            let company = program.folder.join("company");
            fs::create_dir_all(company.join("policies")).unwrap();
            let gemini = Gemini {
                company: Some(company.clone()),
                ..at(program.program())
            };
            let question = Question {
                work: Work::Read,
                place: super::super::Place::Nowhere,
                text: "q",
                system: "s",
                form: "{}",
            };
            assert!(gemini.answer(&question).is_ok());
            fs::write(company.join(file), "").unwrap();
            let why = gemini.answer(&question).unwrap_err();
            assert!(why.contains("Your company"), "{file}: {why}");
            assert_eq!(program.starts().len(), 1, "{file}");
        }
    }

    #[test]
    fn a_failure_looks_like_one() {
        assert_eq!(read(b""), Err("Gemini gave no answer".into()));
        let limit = br#"{"error":{"message":"You reached your limit"}}"#;
        assert_eq!(read(limit), Err("You reached your limit".into()));
    }
}
