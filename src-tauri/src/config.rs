//! What you choose in the first-run setup and in Settings, kept in `config.json`.

use crate::pr::is_name;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{fs, path::Path, sync::RwLock};

/// When Claude reads a PR without being asked to.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Reading {
    /// Every PR in your lists, in the background.
    All,
    /// A PR when you open it.
    #[default]
    Opened,
    /// Never. Nothing is sent to Claude at all.
    Off,
}

/// How a comment says what kind it is: `[S]`, `Suggestion:` or nothing.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tags {
    Letters,
    Words,
    #[default]
    None,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Config {
    /// Organisations and accounts whose PRs Sift shows. Everything else is refused.
    pub owners: Vec<String>,
    pub reading: Reading,
    pub tags: Tags,
    /// Who Claude writes for, such as "a mobile engineer who likes small changes".
    pub about: String,
    pub language: String,
    /// The folder that holds your checkouts, such as `~/code`.
    pub code: String,
    /// Path patterns for the risk rules. Null uses the ones that come with Sift.
    pub risk: Value,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            owners: Vec::new(),
            reading: Reading::default(),
            tags: Tags::default(),
            about: String::new(),
            language: "English".into(),
            code: String::new(),
            risk: Value::Null,
        }
    }
}

impl Config {
    pub fn load(file: &Path) -> Result<Self, String> {
        match fs::read(file) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| format!("config.json: {e}")),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Self::default()),
            Err(e) => Err(format!("config.json: {e}")),
        }
    }

    pub fn save(&self, file: &Path) -> Result<(), String> {
        if let Some(bad) = self.owners.iter().find(|o| !is_name(o)) {
            return Err(format!("“{bad}” is not a GitHub name"));
        }
        let text = serde_json::to_string_pretty(self).map_err(|e| e.to_string())?;
        // A crash halfway must not leave half a file.
        let next = file.with_extension("json.next");
        fs::write(&next, text).map_err(|e| e.to_string())?;
        fs::rename(&next, file).map_err(|e| e.to_string())
    }

    pub fn has(&self, owner: &str) -> bool {
        self.owners.iter().any(|o| o.eq_ignore_ascii_case(owner))
    }

    /// Limits a search to your owners. Several `user:` filters mean any of them, and it fits organisations too.
    pub fn scope(&self) -> String {
        let all: Vec<String> = self.owners.iter().map(|o| format!("user:{o}")).collect();
        all.join(" ")
    }
}

#[derive(Clone, Default)]
struct Voice {
    about: String,
    language: String,
}

static VOICE: RwLock<Option<Voice>> = RwLock::new(None);

pub fn speak_as(c: &Config) {
    let voice = Voice {
        about: c.about.clone(),
        language: c.language.clone(),
    };
    *VOICE.write().unwrap_or_else(|e| e.into_inner()) = Some(voice);
}

/// A prompt with the reader and the language filled in.
pub fn voiced(prompt: &str) -> String {
    let voice = VOICE.read().unwrap_or_else(|e| e.into_inner()).clone();
    fill(prompt, &voice.unwrap_or_default())
}

fn fill(prompt: &str, v: &Voice) -> String {
    let plain = |s: &str, most: usize| -> String {
        let one = s.split_whitespace().collect::<Vec<_>>().join(" ");
        one.chars().take(most).collect()
    };
    let (about, language) = (plain(&v.about, 300), plain(&v.language, 40));
    let mut text = prompt.replace(
        "{language}",
        if language.is_empty() {
            "English"
        } else {
            &language
        },
    );
    if !about.is_empty() {
        text.push_str(&format!(
            "\n\nThe engineer you write for describes themselves like this: {about}"
        ));
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    fn with(owners: &[&str]) -> Config {
        Config {
            owners: owners.iter().map(|o| o.to_string()).collect(),
            ..Config::default()
        }
    }

    #[test]
    fn starts_empty_and_comes_back_as_saved() {
        let dir = std::env::temp_dir().join(format!("sift-config-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("config.json");
        let _ = fs::remove_file(&file);
        assert_eq!(Config::load(&file).unwrap(), Config::default());
        let c = Config {
            reading: Reading::All,
            tags: Tags::Letters,
            ..with(&["acme", "lee"])
        };
        c.save(&file).unwrap();
        assert_eq!(Config::load(&file).unwrap(), c);
        assert!(with(&["a b"]).save(&file).is_err());
        assert_eq!(Config::load(&file).unwrap(), c);
        fs::write(&file, r#"{"owners":["acme"]}"#).unwrap();
        assert_eq!(Config::load(&file).unwrap(), with(&["acme"]));
        fs::write(&file, "{").unwrap();
        assert!(Config::load(&file).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn only_your_owners_are_in() {
        let c = with(&["acme", "lee"]);
        assert_eq!(c.scope(), "user:acme user:lee");
        assert!(c.has("ACME") && !c.has("other"));
        assert!(!with(&[]).has(""));
    }

    #[test]
    fn a_prompt_names_the_reader_only_when_told() {
        let v = |about: &str, language: &str| Voice {
            about: about.into(),
            language: language.into(),
        };
        assert_eq!(fill("Plain {language}.", &v("", "")), "Plain English.");
        let said = fill("Plain {language}.", &v("a nurse\n who codes", "Malay"));
        assert!(said.starts_with("Plain Malay.") && said.ends_with(": a nurse who codes"));
    }

    #[test]
    fn no_prompt_is_left_with_a_gap() {
        for p in [
            include_str!("../prompts/pr.txt"),
            include_str!("../prompts/check.txt"),
            include_str!("../prompts/left.txt"),
            include_str!("../prompts/stack.txt"),
            include_str!("../prompts/find.txt"),
            include_str!("../prompts/verify.txt"),
            include_str!("../prompts/word.txt"),
            include_str!("../prompts/again.txt"),
            include_str!("../prompts/taste.txt"),
        ] {
            assert!(p.contains("{language}"), "{}", &p[..60]);
            assert!(!fill(p, &Voice::default()).contains(['{', '}']));
        }
    }
}
