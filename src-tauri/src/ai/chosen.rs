//! Which AI services you connected, and which of them does what. Only you connect one: none is ever added for you.

use super::{Work, services};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;
use std::{collections::BTreeMap, sync::RwLock};

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Id {
    Claude,
    Codex,
    Gemini,
    Grok,
}

pub const EVERY: [Id; 4] = [Id::Claude, Id::Codex, Id::Gemini, Id::Grok];

/// What you give to a service as one thing, so that one draft is never the work of two.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Job {
    /// Sum a PR up, look for bugs, and write questions.
    Read,
    /// Draft comments with the whole code at hand.
    Review,
    Search,
    Write,
    Learn,
    /// Open in your own checkout, in a terminal, where you talk to it yourself.
    Fix,
}

impl Work {
    pub fn job(self) -> Job {
        match self {
            Work::Read | Work::Check | Work::Question | Work::Weigh => Job::Read,
            Work::Draft | Work::Verify | Work::Word => Job::Review,
            Work::Find => Job::Search,
            Work::Describe => Job::Write,
            Work::Learn => Job::Learn,
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Chosen {
    pub connected: Vec<Id>,
    pub by: BTreeMap<Job, Id>,
    /// A model you named yourself. Without one the service picks.
    pub models: BTreeMap<Id, String>,
}

fn map<K: Ord + for<'a> Deserialize<'a>, V: for<'a> Deserialize<'a>>(v: &Value) -> BTreeMap<K, V> {
    let all = v.as_object().into_iter().flatten();
    all.filter_map(|(k, v)| {
        let k = serde_json::from_value(k.as_str().into()).ok()?;
        Some((k, serde_json::from_value(v.clone()).ok()?))
    })
    .collect()
}

/// Null means that you were not asked yet. What cannot be read connects nothing: it must never look like that null, and
/// a service of a newer Sift does not take the others with it.
pub fn listed<'de, D: Deserializer<'de>>(from: D) -> Result<Option<Chosen>, D::Error> {
    let v = Value::deserialize(from)?;
    if v.is_null() {
        return Ok(None);
    }
    let connected = v["connected"].as_array().into_iter().flatten();
    Ok(Some(Chosen {
        connected: connected
            .filter_map(|id| serde_json::from_value(id.clone()).ok())
            .collect(),
        by: map(&v["by"]),
        models: map(&v["models"]),
    }))
}

/// It becomes an argument of a program, so it may look like nothing else.
fn is_model(name: &str) -> bool {
    let fine = |c: char| c.is_ascii_alphanumeric() || "-_.:/[]".contains(c);
    name.len() <= 80
        && name.starts_with(|c: char| c.is_ascii_alphanumeric())
        && name.chars().all(fine)
}

impl Chosen {
    pub fn wrong(&self) -> Option<String> {
        let mut named = self.models.values().filter(|m| !m.is_empty());
        named
            .find(|m| !is_model(m))
            .map(|m| format!("“{m}” is not the name of a model"))
    }
}

/// Who does this. Before there was a choice it was Claude, so that stands until you were asked.
pub fn who(chosen: Option<&Chosen>, job: Job) -> Option<Id> {
    let Some(chosen) = chosen else {
        return Some(Id::Claude);
    };
    let id = *chosen.by.get(&job)?;
    chosen.connected.contains(&id).then_some(id)
}

pub fn is_connected(chosen: Option<&Chosen>, id: Id) -> bool {
    chosen.map_or(id == Id::Claude, |c| c.connected.contains(&id))
}

/// The model you named, where that is one.
pub fn model(chosen: Option<&Chosen>, id: Id) -> Option<String> {
    let name = chosen?.models.get(&id)?;
    is_model(name).then(|| name.clone())
}

static CHOSEN: RwLock<Option<Chosen>> = RwLock::new(None);

/// Kept at hand, because each PR in a list needs to know where its answers are.
pub fn choose(chosen: Option<&Chosen>) {
    *CHOSEN.write().unwrap_or_else(|e| e.into_inner()) = chosen.cloned();
}

fn now(job: Job) -> Option<Id> {
    who(
        CHOSEN.read().unwrap_or_else(|e| e.into_inner()).as_ref(),
        job,
    )
}

/// Who reads PRs now, and so whose words come with the list.
pub fn reader() -> Option<Id> {
    now(Job::Read)
}

const NOBODY: &str = "nobody:";

/// The key under which an answer is stored. It starts with the service that gives it, so none is taken for another.
pub fn shelf(work: Work, key: String) -> String {
    match now(work.job()) {
        Some(id) => format!("{}{key}", services::shelf(id)),
        None => format!("{NOBODY}{key}"),
    }
}

/// Whose answer is stored under a key. So the service is the one from when the work began, also when you choose another
/// halfway.
pub fn whose(key: &str) -> Option<Id> {
    if key.starts_with(NOBODY) {
        return None;
    }
    let named = |id: &Id| !services::shelf(*id).is_empty() && key.starts_with(services::shelf(*id));
    Some(EVERY.into_iter().find(named).unwrap_or(Id::Claude))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Config;

    fn read(ai: &str) -> Option<Chosen> {
        let c: Config = serde_json::from_str(&format!(r#"{{"ai":{ai}}}"#)).unwrap();
        c.ai
    }

    #[test]
    fn before_you_were_asked_it_is_claude_and_after_that_only_what_you_connected() {
        assert_eq!(read("null"), None);
        assert_eq!(who(None, Job::Read), Some(Id::Claude));
        assert!(is_connected(None, Id::Claude) && !is_connected(None, Id::Codex));

        let c = read(r#"{"connected":["codex"],"by":{"read":"codex","review":"claude"}}"#);
        let c = c.as_ref();
        assert_eq!(who(c, Job::Read), Some(Id::Codex));
        // Named, but not connected any more.
        assert_eq!(who(c, Job::Review), None);
        assert_eq!(who(c, Job::Search), None);
        assert!(!is_connected(c, Id::Claude));
    }

    #[test]
    fn what_cannot_be_read_connects_nothing() {
        for odd in ["7", "[]", "\"claude\"", "{}", r#"{"connected":"claude"}"#] {
            assert_eq!(read(odd), Some(Chosen::default()), "{odd}");
            assert_eq!(who(read(odd).as_ref(), Job::Read), None, "{odd}");
        }
        let newer = read(
            r#"{"connected":["later","grok"],"by":{"read":"later","learn":"grok","x":"grok"}}"#,
        );
        assert_eq!(newer.as_ref().unwrap().connected, [Id::Grok]);
        assert_eq!(who(newer.as_ref(), Job::Read), None);
        assert_eq!(who(newer.as_ref(), Job::Learn), Some(Id::Grok));
    }

    #[test]
    fn a_model_is_a_name_and_never_a_flag() {
        for good in ["pro", "gpt-6.3-astra", "large[1m]", "org/model:1"] {
            assert!(is_model(good), "{good}");
        }
        for bad in ["", "--tools", "-m", "a b", "a\nb", "$(id)", "é"] {
            assert!(!is_model(bad), "{bad}");
        }
        let named = |m: &str| Chosen {
            models: [(Id::Codex, m.to_string())].into(),
            ..Chosen::default()
        };
        assert_eq!(named("").wrong(), None);
        assert!(
            named("--yolo")
                .wrong()
                .unwrap()
                .contains("not the name of a model")
        );
        // Also when the file was changed by hand.
        assert_eq!(model(Some(&named("--yolo")), Id::Codex), None);
    }

    #[test]
    fn a_key_says_whose_answer_it_is() {
        assert_eq!(whose("brief:1:#7:abc"), Some(Id::Claude));
        assert_eq!(whose("codex:brief:1:#7:abc"), Some(Id::Codex));
        assert_eq!(whose("grok:brief:1:#7:abc"), Some(Id::Grok));
        assert_eq!(whose("nobody:brief:1:#7:abc"), None);
    }
}
