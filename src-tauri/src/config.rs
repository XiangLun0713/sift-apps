//! What you choose in the first-run setup and in Settings, kept in `config.json`.

use crate::{
    ai,
    hear::Hear,
    poll::Times,
    pr::{is_name, is_repository},
};
use serde::{Deserialize, Deserializer, Serialize, de::DeserializeOwned};
use serde_json::Value;
use std::{collections::BTreeMap, fs, path::Path, sync::RwLock};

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
    /// Organisations and accounts. Once you have chosen repositories, only the owners of those, so that an older Sift
    /// can still read this file.
    pub owners: Vec<String>,
    /// The repositories Sift may touch, as `owner/name`. Everything else is refused. Null means that you were not asked
    /// yet, and then every repository of `owners` counts. An empty list means none.
    #[serde(deserialize_with = "listed")]
    pub repos: Option<Vec<String>>,
    pub reading: Reading,
    /// Which AI services you connected, and which does what. Null means that you were not asked yet, and then it is
    /// Claude, as it was before there was a choice.
    #[serde(deserialize_with = "ai::listed")]
    pub ai: Option<ai::Chosen>,
    pub tags: Tags,
    /// Who Claude writes for, such as "a mobile engineer who likes small changes".
    pub about: String,
    pub language: String,
    /// The folder that holds your checkouts, such as `~/code`.
    pub code: String,
    /// More of them, when your projects stand in several places.
    #[serde(deserialize_with = "or_none")]
    pub folders: Vec<String>,
    /// Your own copy of a repository, by `owner/name`, for when Sift finds none or several.
    #[serde(deserialize_with = "or_none")]
    pub copies: BTreeMap<String, String>,
    /// Whether there is a terminal. It is off until you turn it on.
    pub terminal: bool,
    /// Path patterns for the risk rules. Null uses the ones that come with Sift.
    pub risk: Value,
    /// The GitHub account of a service of your own that reviews PRs. Empty when you have none. Nothing is sent to it.
    pub service: String,
    /// When Sift checks GitHub by itself.
    pub sync: Times,
    /// Whether GitHub's own notifications tell Sift what to look at in between, and which of them alert you.
    pub hear: Hear,
    /// Whether you may send things of your own in to the marketplace, where everyone can read them.
    pub send: bool,
    /// Whether Sift may join PRs into one stack on GitHub. Off, because nobody tried it on a real repository yet.
    pub stacks: bool,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            owners: Vec::new(),
            repos: None,
            reading: Reading::default(),
            ai: None,
            tags: Tags::default(),
            about: String::new(),
            language: "English".into(),
            code: String::new(),
            folders: Vec::new(),
            copies: BTreeMap::new(),
            terminal: false,
            risk: Value::Null,
            service: String::new(),
            sync: Times::default(),
            hear: Hear::default(),
            send: false,
            stacks: false,
        }
    }
}

/// GitHub counts up to 256 characters of a search without its filters, and names no limit for those. One of 4,000 in an
/// address still worked in December 2026, so this leaves room for what else stands in it.
const LONGEST_SCOPE: usize = 2_000;

/// The name of a person or of an app, which GitHub also writes with `[bot]` behind it.
fn is_account(name: &str) -> bool {
    is_name(name.strip_suffix("[bot]").unwrap_or(name))
}

/// The two halves of `owner/name`.
fn halves(repo: &str) -> Option<(&str, &str)> {
    repo.split_once('/')
        .filter(|(owner, name)| is_name(owner) && is_repository(name))
}

/// What cannot be read is not allowed. It must never look like a question that was not asked yet.
fn listed<'de, D: Deserializer<'de>>(from: D) -> Result<Option<Vec<String>>, D::Error> {
    Ok(match Value::deserialize(from)? {
        Value::Null => None,
        Value::Array(all) => Some(
            (all.iter().filter_map(Value::as_str))
                .filter(|r| halves(r).is_some())
                .map(str::to_string)
                .collect(),
        ),
        _ => Some(Vec::new()),
    })
}

/// What cannot be read costs you nothing else in the file.
fn or_none<'de, D: Deserializer<'de>, T: Default + DeserializeOwned>(
    from: D,
) -> Result<T, D::Error> {
    Ok(serde_json::from_value(Value::deserialize(from)?).unwrap_or_default())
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
        if !self.service.is_empty() && !is_account(&self.service) {
            return Err(format!("“{}” is not a GitHub name", self.service));
        }
        if let Some(wrong) = self.ai.as_ref().and_then(ai::Chosen::wrong) {
            return Err(wrong);
        }
        let text = serde_json::to_string_pretty(self).map_err(|e| e.to_string())?;
        // A crash halfway must not leave half a file.
        let next = file.with_extension("json.next");
        fs::write(&next, text).map_err(|e| e.to_string())?;
        fs::rename(&next, file).map_err(|e| e.to_string())
    }

    /// The one question that opens a repository. Everything that shows, reads or sends something asks it.
    pub fn has(&self, owner: &str, name: &str) -> bool {
        match &self.repos {
            Some(all) => (all.iter().filter_map(|r| halves(r)))
                .any(|(o, n)| o.eq_ignore_ascii_case(owner) && n.eq_ignore_ascii_case(name)),
            None => !name.is_empty() && self.owners.iter().any(|o| o.eq_ignore_ascii_case(owner)),
        }
    }

    /// Whose people can be searched for, and whom an AI session can be given. This opens no repository.
    pub fn owners_by_name(&self) -> Vec<String> {
        let Some(repos) = &self.repos else {
            return self.owners.clone();
        };
        let mut all: Vec<String> = Vec::new();
        for (owner, _) in repos.iter().filter_map(|r| halves(r)) {
            if !all.iter().any(|o| o.eq_ignore_ascii_case(owner)) {
                all.push(owner.into());
            }
        }
        all
    }

    /// Whether an owner is among those. This opens no repository either.
    pub fn names_owner(&self, owner: &str) -> bool {
        (self.owners_by_name().iter()).any(|o| o.eq_ignore_ascii_case(owner))
    }

    /// Names in here, beside owners and repositories, that must not leave this Mac, each with what it is. It is only for
    /// holding a text back that names one.
    pub fn private_names(&self) -> Vec<(&str, &'static str)> {
        let folders =
            (std::iter::once(&self.code).chain(&self.folders)).chain(self.copies.values());
        std::iter::once((self.service.trim_end_matches("[bot]"), "your own service"))
            .chain(folders.map(|f| (f.as_str(), "a folder on your Mac")))
            .collect()
    }

    /// What limits a search to your repositories. Several filters of one kind mean any of them. A long list takes
    /// several searches, and without a scope nothing may be asked, because the search would cover all of GitHub.
    pub fn scopes(&self) -> Vec<String> {
        let filters: Vec<String> = match &self.repos {
            Some(all) => all.iter().map(|r| format!("repo:{r}")).collect(),
            None => self.owners.iter().map(|o| format!("user:{o}")).collect(),
        };
        let mut all: Vec<String> = Vec::new();
        for f in filters {
            match all.last_mut() {
                Some(last) if last.len() + 1 + f.len() <= LONGEST_SCOPE => {
                    last.push(' ');
                    last.push_str(&f);
                }
                _ => all.push(f),
            }
        }
        all
    }

    /// These settings as they are saved. Nothing takes back the answer about repositories, or every repository of
    /// their owners would be open again.
    pub fn after(mut self, before: &Self) -> Self {
        self.repos = self.repos.or_else(|| before.repos.clone());
        // Nor the one about AI services, or Claude would be connected again.
        self.ai = self.ai.or_else(|| before.ai.clone());
        if let Some(repos) = &mut self.repos {
            let mut seen = std::collections::HashSet::new();
            repos.retain(|r| seen.insert(r.to_ascii_lowercase()));
            self.owners = self.owners_by_name();
        }
        self
    }
}

#[derive(Clone, Default)]
struct Voice {
    about: String,
    language: String,
}

static VOICE: RwLock<Option<Voice>> = RwLock::new(None);

pub fn speak_as(c: &Config) {
    ai::choose(c.ai.as_ref());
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
        // From before there was a terminal, which is then off.
        fs::write(&file, r#"{"owners":["acme"]}"#).unwrap();
        assert_eq!(Config::load(&file).unwrap(), with(&["acme"]));
        assert!(!Config::load(&file).unwrap().terminal);
        // Broken times never cost you the other settings.
        fs::write(&file, r#"{"owners":["acme"],"sync":{"week":[[0]]}}"#).unwrap();
        assert_eq!(Config::load(&file).unwrap(), with(&["acme"]));
        // Nor do broken folders.
        let odd = r#"{"owners":["acme"],"folders":7,"copies":{"acme/web":null}}"#;
        fs::write(&file, odd).unwrap();
        assert_eq!(Config::load(&file).unwrap(), with(&["acme"]));
        fs::write(&file, "{").unwrap();
        assert!(Config::load(&file).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn your_own_service_is_a_github_name_or_nothing() {
        let file = std::env::temp_dir().join(format!("sift-service-{}.json", std::process::id()));
        let named = |service: &str| Config {
            service: service.into(),
            ..with(&["acme"])
        };
        for good in ["", "helper-bot", "helper-bot[bot]"] {
            named(good).save(&file).unwrap();
            assert_eq!(Config::load(&file).unwrap(), named(good));
        }
        for bad in [
            "helper bot",
            "[bot]",
            "a[bot][bot]",
            "https://x",
            "<b>",
            " ",
        ] {
            let said = named(bad).save(&file).unwrap_err();
            assert!(said.contains("is not a GitHub name"), "{bad}");
        }
        assert_eq!(Config::load(&file).unwrap(), named("helper-bot[bot]"));
        // Settings from before have none.
        assert_eq!(read(r#"{"owners":["acme"]}"#).service, "");
        fs::remove_file(&file).unwrap();
    }

    #[test]
    fn only_your_owners_are_in() {
        let c = with(&["acme", "lee"]);
        assert_eq!(c.scopes(), ["user:acme user:lee"]);
        assert!(c.has("ACME", "web") && !c.has("other", "web"));
        assert!(!with(&[]).has("", "") && !c.has("acme", ""));
        assert!(with(&[]).scopes().is_empty());
    }

    fn read(text: &str) -> Config {
        serde_json::from_str(text).unwrap()
    }

    #[test]
    fn without_an_answer_the_owners_count_and_with_one_only_the_list() {
        let before = read(r#"{"owners":["acme"]}"#);
        assert_eq!(before.repos, None);
        assert!(before.has("acme", "app") && before.has("acme", "secret"));

        let after = read(r#"{"owners":["acme"],"repos":["Acme/App","globex/web"]}"#);
        assert!(after.has("acme", "APP") && !after.has("acme", "secret"));
        // The same name at another owner is another repository.
        assert!(after.has("globex", "web") && !after.has("acme", "web"));
        assert!(!after.has("acme", "") && !after.has("", "app") && !after.has("acme", "app/x"));
        assert_eq!(after.scopes(), ["repo:Acme/App repo:globex/web"]);
        assert!(after.names_owner("ACME") && after.names_owner("globex"));
        assert!(!after.names_owner("initech"));
    }

    #[test]
    fn none_chosen_or_an_unreadable_list_opens_nothing() {
        for repos in [
            "[]",
            "{}",
            "7",
            "\"acme/app\"",
            "[7,\"acme\",\"acme/a b\",\"/x\"]",
        ] {
            let c = read(&format!(r#"{{"owners":["acme"],"repos":{repos}}}"#));
            assert_eq!(c.repos, Some(vec![]), "{repos}");
            assert!(!c.has("acme", "app") && !c.names_owner("acme"), "{repos}");
            assert!(c.scopes().is_empty(), "{repos}");
        }
        // One bad line does not take the good ones with it.
        assert!(read(r#"{"repos":[null,"acme/.github"]}"#).has("acme", ".github"));
    }

    #[test]
    fn two_hundred_repositories_are_asked_about_in_several_searches() {
        let names: Vec<String> = (0..200).map(|i| format!("acme/service-{i:03}")).collect();
        let c = Config {
            repos: Some(names.clone()),
            ..Config::default()
        };
        let scopes = c.scopes();
        assert!(scopes.len() > 1 && scopes.iter().all(|s| s.len() <= LONGEST_SCOPE));
        let asked: Vec<&str> = scopes.iter().flat_map(|s| s.split(' ')).collect();
        let want: Vec<String> = names.iter().map(|n| format!("repo:{n}")).collect();
        assert_eq!(asked, want);
        assert!(c.has("acme", "service-199") && !c.has("acme", "service-200"));
    }

    #[test]
    fn an_answer_stays_and_an_older_sift_still_finds_its_owners() {
        let chosen = Config {
            repos: Some(
                ["acme/app", "ACME/App", "acme/web", "globex/web"]
                    .map(String::from)
                    .into(),
            ),
            ..with(&["acme", "initech"])
        }
        .after(&with(&["acme", "initech"]));
        assert_eq!(chosen.owners, ["acme", "globex"]);
        assert_eq!(chosen.repos.as_ref().unwrap().len(), 3);
        // A window that still has the old settings.
        let late = with(&["acme"]).after(&chosen);
        assert_eq!((&late.repos, &late.owners), (&chosen.repos, &chosen.owners));
        let none = Config {
            repos: Some(vec![]),
            ..chosen.clone()
        };
        assert!(none.after(&chosen).owners.is_empty());
        assert_eq!(with(&["acme"]).after(&with(&[])), with(&["acme"]));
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
