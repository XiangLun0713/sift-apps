//! What a plugin gives back, checked and cut to what Sift draws. `plugins/plugin.d.ts` says the same to whoever writes one.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

const PARTS: usize = 12;
const ROWS: usize = 20;
const LETTERS: usize = 300;
/// On one row of the list, for one plugin.
const WORDS: usize = 2;
const WORD_LETTERS: usize = 24;
const MARKS: usize = 20;
/// One plugin can get the same thing wrong for each line of a PR.
const PROBLEMS: usize = 5;

pub const NO_LIST: &str =
    "It has to give back a list of things to show, such as [{ text: 'Hello' }].";
const NO_PLACES: &str =
    "It has to give back what it adds to each place, such as { list: ['no tests'] }.";
const NO_FILLS: &str =
    "In fills it has to name the places it adds to: panel, brief, comments, log, list or code.";
const NO_WORDS: &str = "For the list it has to give back a few words, such as ['no tests'].";

/// Where a plugin can add something. It can only add, and only here.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Place {
    Panel,
    Brief,
    Comments,
    Log,
    List,
    Code,
}

/// A place in the PR that a part leads to.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct At {
    pub path: String,
    pub line: u64,
}

/// What Sift can draw. All of it is plain text and numbers.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Shows {
    Big {
        big: String,
        label: String,
    },
    List {
        list: Vec<String>,
        more: usize,
    },
    Bars {
        bars: Vec<(String, f64)>,
        more: usize,
    },
    Text {
        text: String,
    },
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Part {
    #[serde(flatten)]
    pub shows: Shows,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<At>,
}

/// Words on a line that the PR adds.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Mark {
    pub path: String,
    pub line: u64,
    pub text: String,
}

/// All that one plugin adds to one PR.
#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Adds {
    /// The places it said it fills. Nothing else of this is ever for another place.
    pub fills: Vec<Place>,
    pub panel: Vec<Part>,
    pub brief: Vec<Part>,
    pub comments: Vec<Part>,
    pub log: Vec<Part>,
    pub list: Vec<String>,
    pub code: Vec<Mark>,
    /// What Sift threw away or cut, and why.
    pub problems: Vec<String>,
}

/// The first letters of a text, and a sign when there were more.
pub fn cut(all: &str, most: usize) -> String {
    let mut short: String = all.chars().take(most).collect();
    if short.len() < all.len() {
        short.push('…');
    }
    short
}

fn words(v: &Value) -> Option<String> {
    match v {
        Value::String(s) => Some(cut(s, LETTERS)),
        Value::Number(n) => Some(cut(&n.to_string(), LETTERS)),
        _ => None,
    }
}

fn at(v: &Value) -> Option<At> {
    Some(At {
        path: v.get("path")?.as_str()?.into(),
        line: v.get("line")?.as_u64()?,
    })
}

fn shows(v: &Value) -> Option<Shows> {
    let more = |all: &Vec<Value>| all.len().saturating_sub(ROWS);
    if let Some(big) = v.get("big") {
        let label = v.get("label").map_or(Some(String::new()), words)?;
        return Some(Shows::Big {
            big: words(big)?,
            label,
        });
    }
    if let Some(all) = v.get("list") {
        let all = all.as_array()?;
        let list = all.iter().take(ROWS).map(words).collect::<Option<_>>()?;
        return Some(Shows::List {
            list,
            more: more(all),
        });
    }
    if let Some(all) = v.get("bars") {
        let all = all.as_array()?;
        let bar = |b: &Value| Some((words(b.get(0)?)?, b.get(1)?.as_f64()?));
        let bars = all.iter().take(ROWS).map(bar).collect::<Option<_>>()?;
        return Some(Shows::Bars {
            bars,
            more: more(all),
        });
    }
    Some(Shows::Text {
        text: words(v.get("text")?)?,
    })
}

fn part(v: &Value) -> Option<Part> {
    Some(Part {
        shows: shows(v)?,
        at: match v.get("at") {
            None | Some(Value::Null) => None,
            Some(place) => Some(at(place)?),
        },
    })
}

fn parts(v: &Value) -> Result<Vec<Part>, String> {
    let all = v.as_array().ok_or(NO_LIST)?;
    if all.len() > PARTS {
        return Err(format!(
            "It gave back {} parts, and Sift shows at most {PARTS}.",
            all.len()
        ));
    }
    let one = |(i, v)| {
        part(v).ok_or_else(|| {
            format!(
                "Sift cannot draw part {} of what it gave back. A part has text, big, list or bars, and can have at: {{ path, line }}.",
                i + 1
            )
        })
    };
    all.iter().enumerate().map(one).collect()
}

fn mark(v: &Value) -> Option<Mark> {
    let At { path, line } = at(v)?;
    Some(Mark {
        path,
        line,
        text: words(v.get("text")?).filter(|t| !t.trim().is_empty())?,
    })
}

fn marks(v: &Value) -> Result<Vec<Mark>, String> {
    let one = |(i, v)| {
        mark(v).ok_or_else(|| {
            format!(
                "Sift cannot draw mark {} on the code. A mark has a path, a line and text.",
                i + 1
            )
        })
    };
    let all = v.as_array().ok_or_else(|| {
        "For the code it has to give back a list of marks, such as [{ path, line, text: 'Look here' }]."
            .to_string()
    })?;
    all.iter().enumerate().map(one).collect()
}

/// What stands in `fills`.
pub fn fills(json: &str) -> Result<Vec<Place>, String> {
    let mut all: Vec<Place> = Vec::new();
    for place in serde_json::from_str::<Vec<Place>>(json).map_err(|_| NO_FILLS)? {
        if !all.contains(&place) {
            all.push(place);
        }
    }
    if all.is_empty() {
        return Err(NO_FILLS.into());
    }
    Ok(all)
}

impl Adds {
    /// From a plugin that is only a function, which fills its own panel.
    pub fn of_panel(json: &str) -> Result<Self, String> {
        let given: Value = serde_json::from_str(json).map_err(|_| NO_LIST)?;
        Ok(Self {
            fills: vec![Place::Panel],
            panel: parts(&given)?,
            ..Self::default()
        })
    }

    /// From one that said which places it fills. What it gives for another place is thrown away.
    pub fn of_places(fills: Vec<Place>, json: &str) -> Result<Self, String> {
        let Ok(Value::Object(given)) = serde_json::from_str(json) else {
            return Err(NO_PLACES.into());
        };
        let mut adds = Self {
            fills,
            ..Self::default()
        };
        for (name, v) in given.iter().filter(|(_, v)| !v.is_null()) {
            let place = Place::deserialize(&Value::from(name.as_str())).ok();
            match place.filter(|p| adds.fills.contains(p)) {
                Some(Place::Panel) => adds.panel = parts(v)?,
                Some(Place::Brief) => adds.brief = parts(v)?,
                Some(Place::Comments) => adds.comments = parts(v)?,
                Some(Place::Log) => adds.log = parts(v)?,
                Some(Place::List) => {
                    let all = v.as_array().ok_or(NO_WORDS)?;
                    adds.list = (all.iter().map(words).collect::<Option<_>>()).ok_or(NO_WORDS)?;
                }
                Some(Place::Code) => adds.code = marks(v)?,
                None => {
                    let name = cut(name, WORD_LETTERS);
                    adds.wrong(if place.is_some() {
                        format!("It gave something for “{name}”, which is not in its fills. Sift threw that away.")
                    } else {
                        format!("“{name}” is not a place that a plugin can fill. Sift threw that away.")
                    });
                }
            }
        }
        Ok(adds)
    }

    fn wrong(&mut self, what: String) {
        if self.problems.len() < PROBLEMS && !self.problems.contains(&what) {
            self.problems.push(what);
        }
    }

    /// Cuts it to the room there is, and to what is in this PR. `pr` is what the plugin was given.
    pub fn fit(mut self, pr: &Value) -> Self {
        self.fit_list();
        let files: HashMap<&str, HashSet<u64>> = (pr["files"].as_array().into_iter().flatten())
            .filter_map(|f| {
                let added = f["addedAt"].as_array().into_iter().flatten();
                Some((
                    f["path"].as_str()?,
                    added.filter_map(Value::as_u64).collect(),
                ))
            })
            .collect();
        let mut wrong = Vec::new();
        let elsewhere = |path: &str| {
            format!(
                "“{}” is not a file of this PR. Sift threw away what leads there.",
                cut(path, LETTERS)
            )
        };
        for part in [
            &mut self.panel,
            &mut self.brief,
            &mut self.comments,
            &mut self.log,
        ]
        .into_iter()
        .flatten()
        {
            if let Some(at) = part.at.take_if(|at| !files.contains_key(&*at.path)) {
                wrong.push(elsewhere(&at.path));
            }
        }
        self.code.retain(|m| match files.get(&*m.path) {
            Some(added) if added.contains(&m.line) => true,
            Some(_) => {
                let (path, line) = (&m.path, m.line);
                wrong.push(format!(
                    "Line {line} of {path} is not one that this PR adds. Sift threw away its mark."
                ));
                false
            }
            None => {
                wrong.push(elsewhere(&m.path));
                false
            }
        });
        let marked = self.code.len();
        if marked > MARKS {
            self.code.truncate(MARKS);
            wrong.push(format!(
                "It marked {marked} lines, and Sift shows the first {MARKS}."
            ));
        }
        for what in wrong {
            self.wrong(what);
        }
        self
    }

    fn fit_list(&mut self) {
        // A row has one line for them.
        let mut all: Vec<String> = (self.list.iter())
            .map(|w| w.split_whitespace().collect::<Vec<_>>().join(" "))
            .filter(|w| !w.is_empty())
            .collect();
        // The row knows a word by what it says, so it can stand there once.
        let mut seen = HashSet::new();
        all.retain(|w| seen.insert(w.clone()));
        if all.len() > WORDS {
            self.wrong(format!(
                "It gave {} words for the list, and Sift shows the first {WORDS}.",
                all.len()
            ));
            all.truncate(WORDS);
        }
        for w in &mut all {
            if w.chars().count() > WORD_LETTERS {
                self.wrong(format!(
                    "“{w}” has more than {WORD_LETTERS} letters, so the list shows only its start."
                ));
                *w = cut(w, WORD_LETTERS - 1);
            }
        }
        // Two long ones can start the same.
        all.dedup();
        self.list = all;
    }
}

#[cfg(test)]
#[path = "shape_tests.rs"]
mod tests;
