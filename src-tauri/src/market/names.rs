//! Names that must not leave this Mac: those of the PRs that Sift has kept, and those in your settings. It knows only
//! names, never what a text means, so it can hold one back and says nothing about the others.

use crate::{
    config::Config,
    pr::{is_name, repository_in},
    store::Store,
};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

/// Sift's own repository is public, so its names are no secret.
pub const SIFT: (&str, &str) = ("XiangLun0713", "sift-apps");
/// Words that stand in every repository. A name made of nothing else is no finding.
const COMMON: &str = "\
add all api app apps assets auth authentication base bin branch browser bug build bump cargo change check chore ci cli \
client clock code common components config console content copy core count css data database date default dependencies \
deps design dev develop development dist docs document draft edit error errors example examples feat feature features \
file files first fix fixes folder form format github gitignore global head helpers home hooks hotfix html icon icons \
image images index info init int item items json just key keys label large largest layout layouts lib license line \
lines link links list local lock log login logs long main make manifest map markdown marketplace master menu merge \
mock mocks mod model models module modules move name new next node now old open options package packages page pages \
path pet pets plugin plugins point prod production project public pull read readme release remove rename report \
request rest revert review root route routes rule rules run scripts search server service services session settings \
setup shared short show side sift simple size sort source spec src staging start state static stats store stories \
story styles sync system tag tags task tasks template test tests text theme time title token tokens tool tools top \
trunk tsx txt type types update use user users util utils value version view views web window with work workflows \
world write yaml yml";
/// What looks like the id of a ticket and is none.
const NO_TICKET: &[&str] = &["UTF", "ISO", "SHA", "RFC", "ES", "HTTP", "BASE", "MD"];
/// An owner is often a company, and its name stands inside other words too, or is written with a space. A shorter one would be found everywhere.
const INSIDE: usize = 5;

fn is_common(word: &str) -> bool {
    static ALL: std::sync::LazyLock<BTreeSet<&str>> =
        std::sync::LazyLock::new(|| COMMON.split_whitespace().collect());
    word.chars().count() < 3 || word.bytes().all(|b| b.is_ascii_digit()) || ALL.contains(word)
}

fn words(text: &str) -> impl Iterator<Item = &str> {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
}

/// `Initech Soft`, `initech-soft` and `initechsoft` are one name to everyone who reads them.
fn joined(text: &str) -> String {
    text.replace([' ', '-', '_', '.'], "")
}

/// Each name in small letters, with what it is the name of.
#[derive(Default)]
pub struct Names {
    all: BTreeMap<String, &'static str>,
    owners: BTreeSet<String>,
    me: String,
}

impl Names {
    fn add(&mut self, name: &str, what: &'static str) {
        let name = name.trim().to_lowercase();
        // Your own name goes with what you send anyway.
        if name != self.me && !words(&name).all(is_common) {
            self.all.entry(name).or_insert(what);
        }
    }

    fn repository(&mut self, owner: &str, name: &str) {
        self.add(owner, "an owner");
        if !name.is_empty() {
            self.add(name, "a repository");
            self.add(&format!("{owner}/{name}"), "a repository");
        }
        let owner = owner.to_lowercase();
        if joined(&owner).chars().count() >= INSIDE
            && owner != self.me
            && !words(&owner).all(is_common)
        {
            self.owners.insert(owner);
        }
    }

    /// The whole path, its last two parts and its file.
    fn path(&mut self, path: &str) {
        let mut ends: Vec<usize> = path.rmatch_indices('/').map(|(at, _)| at + 1).collect();
        ends.truncate(2);
        for at in ends.into_iter().chain([0]) {
            self.add(&path[at..], "a path");
        }
    }

    /// One word is too little to tell a title from any other text. The ids of tickets in it count by themselves.
    fn title(&mut self, title: &str) {
        self.tickets(title);
        if title.chars().count() >= 10 && words(title).count() > 1 {
            self.add(title, "a title");
        }
    }

    fn branch(&mut self, branch: &str) {
        self.tickets(branch);
        self.add(branch, "a branch");
    }

    fn tickets(&mut self, text: &str) {
        let part = |c: char| !c.is_ascii_alphanumeric();
        let all: Vec<&str> = text.split(part).collect();
        for two in all.windows(2) {
            let [team, number] = two else { continue };
            let is_team = team.len() > 1
                && team.starts_with(|c: char| c.is_ascii_uppercase())
                && (team.bytes()).all(|b| b.is_ascii_uppercase() || b.is_ascii_digit());
            let is_number = !number.is_empty() && number.bytes().all(|b| b.is_ascii_digit());
            let ticket = format!("{team}-{number}");
            if is_team && is_number && !NO_TICKET.contains(team) && text.contains(&ticket) {
                self.add(&ticket, "a ticket");
            }
        }
    }

    /// Goes through anything GitHub said, whichever question it answers.
    fn walk(&mut self, v: &Value) {
        match v {
            Value::Array(all) => all.iter().for_each(|v| self.walk(v)),
            Value::Object(o) => {
                let is = |v: &Value, (owner, name): (&str, &str)| {
                    v["owner"]["login"] == owner && v["name"] == name
                };
                let repo = &v["repository"];
                if is(repo, SIFT) {
                    return;
                }
                if let (Some(owner), Some(name)) =
                    (repo["owner"]["login"].as_str(), repo["name"].as_str())
                {
                    self.repository(owner, name);
                }
                if let (Some(owner), Some(name)) = (v["owner"].as_str(), v["repo"].as_str())
                    && is_name(owner)
                {
                    if (owner, name) == SIFT {
                        return;
                    }
                    self.repository(owner, name);
                }
                for (key, v) in o {
                    match (key.as_str(), v.as_str()) {
                        ("login" | "slug" | "combinedSlug", Some(name)) => {
                            self.add(name, "a person or a team")
                        }
                        ("title", Some(title)) if o.contains_key("number") => self.title(title),
                        ("headRefName" | "baseRefName", Some(branch)) => self.branch(branch),
                        ("path", Some(path)) => self.path(path),
                        _ => self.walk(v),
                    }
                }
            }
            _ => {}
        }
    }

    pub fn of(store: &Store, config: &Config) -> Result<Self, String> {
        let mut names = Self::default();
        if let Some(queue) = store.get("queue") {
            let queue: Value = serde_json::from_str(&queue).map_err(|e| e.to_string())?;
            names.me = queue["me"].as_str().unwrap_or_default().to_lowercase();
        }
        for owner in &config.owners {
            names.repository(owner, "");
        }
        for repo in config.repos.iter().flatten() {
            if let Some((owner, name)) = repo.split_once('/')
                && (owner, name) != SIFT
            {
                names.repository(owner, name);
            }
        }
        for (name, what) in config.private_names() {
            names.add(name, what);
        }

        let db = store.db();
        let fails = |e: rusqlite::Error| e.to_string();
        let mut all = db
            .prepare("select key, value from doc where key not like 'market:%'")
            .map_err(fails)?;
        let mut rows = all.query([]).map_err(fails)?;
        while let Some(row) = rows.next().map_err(fails)? {
            let (key, value): (String, String) =
                (row.get(0).map_err(fails)?, row.get(1).map_err(fails)?);
            if names.keyed(&key)
                && let Ok(value) = serde_json::from_str(&value)
            {
                names.walk(&value);
            }
        }
        // Your own work outlives what GitHub said about its PRs.
        for list in [
            "select pr from draft",
            "select pr from mark",
            "select pr from scar",
        ] {
            let mut all = db.prepare(list).map_err(fails)?;
            let mut rows = all.query([]).map_err(fails)?;
            while let Some(row) = rows.next().map_err(fails)? {
                names.keyed(&row.get::<_, String>(0).map_err(fails)?);
            }
        }
        Ok(names)
    }

    /// The repository in the name of something kept, such as `files:acme/web#7@abc`. False when it is Sift's own.
    fn keyed(&mut self, key: &str) -> bool {
        let name = key.rsplit_once(':').map_or(key, |(_, name)| name);
        match repository_in(name) {
            Some(repo) if repo == SIFT => false,
            Some((owner, name)) if is_name(owner) => {
                self.repository(owner, name);
                true
            }
            _ => true,
        }
    }

    /// The names in one line, each with what it is.
    pub fn found(&self, line: &str) -> Vec<(String, &'static str)> {
        let line = line.to_lowercase();
        let there: BTreeSet<&str> = words(&line).collect();
        let whole = |name: &str| {
            line.match_indices(name).any(|(at, _)| {
                let edge = |c: Option<char>| !c.is_some_and(char::is_alphanumeric);
                edge(line[..at].chars().next_back()) && edge(line[at + name.len()..].chars().next())
            })
        };
        let named = (self.all.iter())
            .filter(|(name, _)| {
                words(name).next().is_some_and(|w| there.contains(w)) && whole(name)
            })
            .map(|(name, what)| (name.clone(), *what));
        let flat = joined(&line);
        let inside = (self.owners.iter())
            .filter(|o| flat.contains(&joined(o)) && !whole(o))
            .map(|o| (o.clone(), "an owner"));
        named.chain(inside).collect()
    }
}

#[cfg(test)]
#[path = "names_tests.rs"]
mod tests;
