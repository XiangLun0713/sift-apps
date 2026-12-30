//! A second judgement of risk that reads the code. It is off until you turn it on, and only the page of your own record
//! shows it. Claude answers five plain questions, each with the line that proves it. Here every line is looked up in the
//! diff. The rules that weigh the answers are in `src/weigh/weigh.ts`.

use crate::{
    ai::{self, Place, Work},
    claude::{self, Turn},
    pr::repository_in,
    questions::Shown,
    same::Same,
    store::Store,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

/// Raise this when the prompt changes enough that old answers should be replaced.
const VERSION: u32 = 1;

/// `first` is the rating of Sift's own rules at that time, because a closed PR is not rated again.
pub const TABLE: &str = "create table if not exists weighed (pr text not null, code text not null, title text not null, first text not null, said text not null, truer text, at integer not null default (unixepoch('subsec') * 1000), primary key (pr, code))";

const ASKS: [&str; 5] = ["stored", "reach", "fails", "undo", "test"];
/// A line with fewer letters and digits, such as `}` or `return;`, is in every diff and proves nothing.
const TELLING: usize = 8;

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn key(pr: &Value, code: &str) -> String {
    ai::shelf(
        Work::Weigh,
        format!("weigh:{VERSION}:#{}:{code}", pr["number"]),
    )
}

/// The author can write anything in a comment, so it proves nothing. In some languages one of these starts code. The
/// answer then only loses its proof, and counts as the careful one.
fn is_comment(line: &str) -> bool {
    ["//", "/*", "{/*", "*", "#", "--", "<!--", "\"\"\"", "'''"]
        .iter()
        .any(|c| line.trim_start().starts_with(c))
}

/// Whether a comment that began further up is still open at this line.
fn inside_comment(shown: &Shown, path: &str, line: u64) -> bool {
    for above in (1..line).rev().map_while(|n| shown.text(path, n)) {
        let start = above.trim_start();
        let opens = ["/*", "{/*", "<!--"].iter().any(|c| start.starts_with(c));
        if above.contains("*/") || above.contains("-->") {
            return false;
        }
        if opens {
            return true;
        }
    }
    false
}

fn tells(line: &str) -> bool {
    line.chars().filter(|c| c.is_alphanumeric()).count() >= TELLING && !is_comment(line)
}

/// Whether the diff takes this line out of the file.
fn removed(files: &[Value], path: &str, code: &str) -> bool {
    (files.iter())
        .filter(|f| s(&f["path"]) == path)
        .flat_map(|f| s(&f["patch"]).lines())
        .any(|l| l.strip_prefix('-').is_some_and(|l| l.trim() == code))
}

/// One answer for each question. A proof stays only when its line is really there. One of a line that was removed has
/// no number.
fn proven(said: &Value, files: &[Value]) -> Vec<Value> {
    let shown = Shown::of(files);
    let one = |ask: &str| {
        let answer = &said[ask];
        let (path, code) = (s(&answer["path"]), s(&answer["code"]).trim());
        let mut kept = json!({ "ask": ask, "word": s(&answer["word"]) });
        if !tells(code) {
            return kept;
        }
        let near = answer["line"].as_u64().unwrap_or(0);
        if let Some(line) = shown.find(path, near, code) {
            if !inside_comment(&shown, path, line) {
                kept["path"] = path.into();
                kept["line"] = line.into();
                kept["text"] = code.into();
            }
        } else if removed(files, path, code) {
            kept["path"] = path.into();
            kept["text"] = code.into();
        }
        kept
    };
    ASKS.into_iter().map(one).collect()
}

/// What Claude answered about this code, with whether it was asked just now. It never gets the title or the description:
/// the author's words are no proof of what the code does.
pub fn answers(store: &Store, pr: &Value, files: &str) -> Result<(Value, bool), String> {
    let key = key(pr, &claude::hash(&[files]));
    let _turn = Turn::take(&key);
    if let Some(known) = store.get(&key).and_then(|k| serde_json::from_str(&k).ok()) {
        return Ok((known, false));
    }
    let list: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    if list.is_empty() {
        return Err("This PR has no changed files".into());
    }
    let mut unnamed = pr.clone();
    unnamed["title"] = "".into();
    unnamed["body"] = "".into();
    let (text, unread) = claude::question(&unnamed, &list, false);
    let answer = ai::ask(
        Work::Weigh,
        Place::Nowhere,
        &key,
        &text,
        include_str!("../prompts/weigh.txt"),
        include_str!("../prompts/weigh.json"),
    )?;
    let answers = proven(&answer["said"], &list);
    let done = json!({ "answers": answers, "unread": unread, "usd": answer["usd"] });
    store.put(&key, &done.to_string())?;
    Ok((done, true))
}

/// A rating by Sift's own rules, as the window worked it out.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Risk {
    Low,
    Medium,
    High,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct First {
    pub risk: Risk,
    pub why: Vec<String>,
}

/// Which of the two was right about a PR, in your eyes.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Truer {
    First,
    Second,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Weighed {
    pub pr: String,
    pub code: String,
    pub title: String,
    pub first: First,
    pub said: Value,
    pub truer: Option<Truer>,
}

/// Puts both on your record. Once you have said which one was right, that version stays as you saw it.
pub fn note(
    store: &Store,
    pr: &Value,
    files: &str,
    first: &First,
    said: &Value,
) -> Result<(), String> {
    let first = serde_json::to_string(first).map_err(|e| e.to_string())?;
    let (name, code) = (claude::name(pr), claude::hash(&[files]));
    store
        .db()
        .execute(
            "insert into weighed (pr, code, title, first, said) values (?1, ?2, ?3, ?4, ?5)
            on conflict (pr, code) do update set title = ?3, first = ?4, said = ?5 where truer is null",
            (name, code, s(&pr["title"]), first, said.to_string()),
        )
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Your record, newest first: the newest version of each PR, and every one you decided on.
pub fn all(store: &Store, has: impl Fn(&str, &str) -> bool) -> Result<Vec<Weighed>, String> {
    let run = || -> rusqlite::Result<Vec<Weighed>> {
        store
            .db()
            .prepare(
                "select pr, code, title, first, said, truer from weighed w
                where truer is not null or not exists
                    (select 1 from weighed n where n.pr = w.pr and (n.at, n.rowid) > (w.at, w.rowid))
                order by at desc, rowid desc",
            )?
            .query_map([], |r| {
                let (first, said): (String, String) = (r.get(3)?, r.get(4)?);
                let truer: Option<String> = r.get(5)?;
                Ok((serde_json::from_str(&first).ok())
                    .zip(serde_json::from_str(&said).ok())
                    .map(|(first, said)| {
                        Ok(Weighed {
                            pr: r.get(0)?,
                            code: r.get(1)?,
                            title: r.get(2)?,
                            first,
                            said,
                            truer: truer.and_then(|t| serde_json::from_value(t.into()).ok()),
                        })
                    }))
            })?
            .filter_map(|row| row.transpose().map(Result::flatten))
            .collect()
    };
    let mut all = run().map_err(|e| e.to_string())?;
    all.retain(|w| repository_in(&w.pr).is_some_and(|(owner, name)| has(owner, name)));
    Ok(all)
}

/// Your word on one version of a PR. Without one, it is open again.
pub fn decide(store: &Store, pr: &str, code: &str, truer: Option<Truer>) -> Result<(), String> {
    let truer = truer.map(|t| match t {
        Truer::First => "first",
        Truer::Second => "second",
    });
    store
        .db()
        .execute(
            "update weighed set truer = ? where pr = ? and code = ?",
            (truer, pr, code),
        )
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// After a merge from main the same change has another diff. The answer goes with it, and so does what you said about it.
pub fn carry(store: &Store, pr: &Value, was: &str, now: &str, same: &Same) {
    let (old, new) = (claude::hash(&[was]), claude::hash(&[now]));
    let known = store.get(&key(pr, &old));
    let Some(mut said) = known.and_then(|k| serde_json::from_str::<Value>(&k).ok()) else {
        return;
    };
    // Those without a line point at nothing that can move.
    let all = said["answers"].as_array().cloned().unwrap_or_default();
    let (lined, mut rest): (Vec<_>, Vec<_>) = all.into_iter().partition(|a| a["line"].is_u64());
    let mut lined = Value::Array(lined);
    if same.place(&mut lined).is_none() {
        return;
    }
    rest.extend(lined.as_array().cloned().unwrap_or_default());
    said["answers"] = rest.into();
    let said = said.to_string();
    if store.put(&key(pr, &new), &said).is_ok() {
        let _ = store.db().execute(
            "update or ignore weighed set code = ?, said = ? where pr = ? and code = ?",
            (new, said, claude::name(pr), old),
        );
    }
}

#[cfg(test)]
mod tests;
