//! A review drafted by Claude: find, check against the code, then word it. Only when you ask for it.

use crate::{
    ai::{self, Place, Work, halt},
    claude,
    code::Trees,
    github,
    store::Store,
    taste,
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::path::Path;

/// Raise this when a prompt changes enough that old drafts should be replaced.
const VERSION: u32 = 1;
const TONE_LIMIT: usize = 12_000;

pub struct Desk<'a> {
    pub store: &'a Store,
    pub trees: &'a Trees,
    /// Where the code is kept.
    pub root: &'a Path,
    /// How you write, and what Claude learnt from your edits.
    pub tone: &'a str,
    /// What you care about, one line each.
    pub taste: &'a [String],
}

#[derive(Deserialize)]
pub struct Comment {
    path: String,
    line: u64,
    text: String,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn list(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}

/// The start holds your own comments and the end the newest lessons, so a long file loses its middle.
fn shorten(tone: &str) -> String {
    let chars: Vec<char> = tone.chars().collect();
    if chars.len() <= TONE_LIMIT {
        return tone.into();
    }
    let half = TONE_LIMIT / 2;
    let text = |c: &[char]| c.iter().collect::<String>();
    format!(
        "{}\n…\n{}",
        text(&chars[..half]),
        text(&chars[chars.len() - half..])
    )
}

fn numbered(items: &[Value]) -> String {
    let with: Vec<Value> = (items.iter().enumerate())
        .map(|(i, f)| {
            let mut f = f.clone();
            f["number"] = (i + 1).into();
            f
        })
        .collect();
    Value::Array(with).to_string()
}

fn verdict(all: &Value, number: usize) -> Option<&Value> {
    let all = all["said"]["verdicts"].as_array()?;
    all.iter()
        .find(|v| v["number"].as_u64() == Some(number as u64))
}

/// Splits the findings into those that held and those that did not. No verdict counts as not confirmed.
fn sift(findings: &[Value], verdicts: &Value) -> (Vec<Value>, Vec<Value>) {
    let (mut kept, mut dropped) = (Vec::new(), Vec::new());
    for (i, f) in findings.iter().enumerate() {
        let v = verdict(verdicts, i + 1);
        if v.is_some_and(|v| v["holds"] == true) {
            let v = v.unwrap();
            let mut f = f.clone();
            for field in ["tag", "line", "why"] {
                f[field] = v[field].clone();
            }
            kept.push(f);
        } else {
            let why = v.map_or("It could not be confirmed.", |v| s(&v["why"]));
            dropped.push(json!({ "what": f["what"], "why": why }));
        }
    }
    (kept, dropped)
}

fn shelf(what: &str, pr: &Value, of: &[&str]) -> String {
    let key = format!("{what}:{VERSION}:#{}:{}", pr["number"], claude::hash(of));
    ai::shelf(Work::Draft, key)
}

fn key(pr: &Value, files: &str) -> String {
    shelf("review", pr, &[files])
}

fn again_key(pr: &Value, files: &str, asked: &str) -> String {
    shelf("again", pr, &[files, asked])
}

/// The PR with what others already said on it, and the files that are not in it.
fn material(pr: &Value, files: &[Value], said: &str) -> (String, Vec<Value>) {
    let (question, unread) = claude::question(pr, files, false);
    let text = format!("{question}\n\n<already_said>\n{said}\n</already_said>");
    (text, unread)
}

fn tone(desk: &Desk) -> String {
    format!("<tone>\n{}\n</tone>", shorten(desk.tone))
}

fn cost(answer: &Value) -> f64 {
    answer["usd"].as_f64().unwrap_or(0.0)
}

/// Looks for problems with the code at hand, then checks each one. Gives what held, what did not, and the cost.
fn look(
    desk: &Desk,
    key: &str,
    question: &str,
    code: &Path,
    step: &impl Fn(&str),
) -> Result<(Vec<Value>, Vec<Value>, f64), String> {
    step("Reading the code");
    let found = ai::ask(
        Work::Draft,
        Place::Code(code),
        key,
        &format!(
            "{question}\n\n{}\n\n{}",
            tone(desk),
            taste::told(desk.taste)
        ),
        include_str!("../prompts/find.txt"),
        include_str!("../prompts/find.json"),
    )?;
    let findings = list(&found["said"]["findings"]);
    if findings.is_empty() {
        return Ok((Vec::new(), Vec::new(), cost(&found)));
    }
    step("Checking each finding");
    let checked = ai::ask(
        Work::Verify,
        Place::Code(code),
        key,
        &format!(
            "{question}\n\n<findings>\n{}\n</findings>",
            numbered(&findings)
        ),
        include_str!("../prompts/verify.txt"),
        include_str!("../prompts/verify.json"),
    )?;
    let (kept, dropped) = sift(&findings, &checked);
    Ok((kept, dropped, cost(&found) + cost(&checked)))
}

/// Puts what held in your words. Gives the comments and the cost.
fn word(
    desk: &Desk,
    key: &str,
    kept: &[Value],
    step: &impl Fn(&str),
) -> Result<(Vec<Value>, f64), String> {
    if kept.is_empty() {
        return Ok((Vec::new(), 0.0));
    }
    step("Writing in your tone");
    let worded = ai::ask(
        Work::Word,
        Place::Nowhere,
        key,
        &format!(
            "{}\n\n<findings>\n{}\n</findings>",
            tone(desk),
            numbered(kept)
        ),
        include_str!("../prompts/word.txt"),
        include_str!("../prompts/word.json"),
    )?;
    let texts = list(&worded["said"]["comments"]);
    let comments = (kept.iter().enumerate())
        .map(|(i, f)| {
            let text = texts
                .iter()
                .find(|t| t["number"].as_u64() == Some(i as u64 + 1));
            let text = text.map_or(s(&f["what"]), |t| s(&t["text"]));
            json!({ "path": f["path"], "line": f["line"], "tag": f["tag"], "text": text, "why": f["why"] })
        })
        .collect();
    Ok((comments, cost(&worded)))
}

/// Drafts the review of a PR, unless this very diff was drafted before. Says whether Claude was asked.
pub fn draft(
    desk: &Desk,
    pr: &Value,
    files: &str,
    step: impl Fn(&str),
) -> Result<(Value, bool), String> {
    let key = key(pr, files);
    if let Some(known) = desk
        .store
        .get(&key)
        .and_then(|k| serde_json::from_str(&k).ok())
    {
        return Ok((known, false));
    }
    let list_of_files: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    if list_of_files.is_empty() {
        return Err("This PR has no changed files".into());
    }
    step("Getting the code");
    let (question, unread) = material(pr, &list_of_files, &github::talk(pr)?);
    halt::check()?;
    let (kept, dropped, usd) = (desk.trees).with(desk.root, pr, |code| {
        look(desk, &key, &question, code, &step)
    })?;
    let (comments, more) = word(desk, &key, &kept, &step)?;
    let done =
        json!({ "comments": comments, "dropped": dropped, "unread": unread, "usd": usd + more });
    desk.store.put(&key, &done.to_string())?;
    Ok((done, true))
}

/// Whether each drafted comment still holds in the new code.
fn still(key: &str, question: &str, asked: &str, code: &Path) -> Result<Value, String> {
    ai::ask(
        Work::Verify,
        Place::Code(code),
        key,
        &format!("{question}\n\n<comments>\n{asked}\n</comments>"),
        include_str!("../prompts/again.txt"),
        include_str!("../prompts/again.json"),
    )
}

/// After a push: which drafted comments still stand, and where they belong now.
pub fn again(
    desk: &Desk,
    pr: &Value,
    files: &str,
    comments: &[Comment],
    step: impl Fn(&str),
) -> Result<Value, String> {
    let items: Vec<Value> = (comments.iter())
        .map(|c| json!({ "path": c.path, "line": c.line, "comment": c.text }))
        .collect();
    let asked = numbered(&items);
    let key = again_key(pr, files, &asked);
    if let Some(known) = desk
        .store
        .get(&key)
        .and_then(|k| serde_json::from_str(&k).ok())
    {
        return Ok(known);
    }
    step("Getting the new code");
    let list_of_files: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    let (question, _) = material(pr, &list_of_files, &github::talk(pr)?);
    let answer = desk.trees.with(desk.root, pr, |code| {
        step("Checking your draft again");
        still(&key, &question, &asked, code)
    })?;
    // Without a verdict a comment stays, because only you may throw it away.
    let verdicts: Vec<Value> = (1..=comments.len())
        .map(|n| {
            let known = verdict(&answer, n).cloned();
            known.unwrap_or(json!({ "number": n, "holds": true, "why": "", "line": 0 }))
        })
        .collect();
    let done = json!({ "verdicts": verdicts, "usd": answer["usd"] });
    desk.store.put(&key, &done.to_string())?;
    Ok(done)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::testing;

    #[test]
    fn asks_as_it_always_did() {
        let (pr, files) = (testing::pr(), testing::files());
        let list: Vec<Value> = serde_json::from_str(&files).unwrap();
        let (question, _) = material(&pr, &list, "robin: ok");
        testing::unchanged("draft", |store, code| {
            let desk = &Desk {
                store,
                trees: &Trees::default(),
                root: Path::new("/nowhere"),
                tone: "Short.",
                taste: &["Tests".to_string()],
            };
            let (kept, dropped, usd) = look(desk, "", &question, code, &|_| {}).unwrap();
            let (comments, more) = word(desk, "", &kept, &|_| {}).unwrap();
            (key(&pr, &files), json!([comments, dropped, usd, more]))
        });
        testing::unchanged("again", |_, code| {
            (
                again_key(&pr, &files, "[]"),
                still("", &question, "[]", code).unwrap(),
            )
        });
    }

    #[test]
    fn only_what_was_confirmed_is_kept() {
        let f = |w: &str| json!({ "path": "a.ts", "line": 1, "tag": "R", "what": w });
        let v = json!({ "said": { "verdicts": [
            { "number": 2, "holds": true, "why": "shown", "tag": "S", "line": 9 },
            { "number": 1, "holds": false, "why": "wrong", "tag": "R", "line": 1 },
        ] } });
        let (kept, dropped) = sift(&[f("one"), f("two"), f("three")], &v);
        assert_eq!(
            kept,
            [json!({ "path": "a.ts", "line": 9, "tag": "S", "what": "two", "why": "shown" })]
        );
        assert_eq!(dropped.len(), 2);
        assert_eq!(s(&dropped[1]["why"]), "It could not be confirmed.");
    }

    #[test]
    fn a_drafted_diff_is_not_drafted_again() {
        let store = Store::memory();
        store
            .put(
                &format!("review:{VERSION}:#7:{}", claude::hash(&["[1]"])),
                r#"{"comments":[]}"#,
            )
            .unwrap();
        let desk = Desk {
            store: &store,
            trees: &Trees::default(),
            root: Path::new("/nowhere"),
            tone: "",
            taste: &[],
        };
        let (_, asked) = draft(&desk, &json!({ "number": 7 }), "[1]", |_| {}).unwrap();
        assert!(!asked);
    }

    #[test]
    fn a_long_tone_file_keeps_its_start_and_end() {
        let tone = format!("first{}last", "é".repeat(TONE_LIMIT));
        let short = shorten(&tone);
        assert!(short.starts_with("first") && short.ends_with("last"));
        assert!(short.chars().count() <= TONE_LIMIT + 3);
    }

    /// Asks Claude for real. Needs SIFT_DB, SIFT_PR, SIFT_CODE and SIFT_TONE, and writes nothing to GitHub.
    #[test]
    #[ignore]
    fn a_real_draft() {
        testing::for_real();
        let env = |k: &str| std::env::var(k).unwrap();
        let store = Store::open(Path::new(&env("SIFT_DB"))).unwrap();
        let queue: Value = serde_json::from_str(&store.get("queue").unwrap()).unwrap();
        let number: u64 = env("SIFT_PR").parse().unwrap();
        let all = [list(&queue["asked"]), list(&queue["mine"])].concat();
        let pr = all.iter().find(|p| p["number"] == number).unwrap();
        let files = github::files(&store, pr).unwrap();
        let tone = std::fs::read_to_string(env("SIFT_TONE")).unwrap();
        let root = env("SIFT_CODE");
        let desk = Desk {
            store: &store,
            trees: &Trees::default(),
            root: Path::new(&root),
            tone: &tone,
            taste: &[],
        };
        let from = std::time::Instant::now();
        let (done, _) = draft(&desk, pr, &files, |s| {
            println!("{:>4}s {s}", from.elapsed().as_secs())
        })
        .unwrap();
        println!("{:>4}s done\n{done:#}", from.elapsed().as_secs());
        let comments: Vec<Comment> = (list(&done["comments"]).iter())
            .map(|c| serde_json::from_value(c.clone()).unwrap())
            .collect();
        let still = again(&desk, pr, &files, &comments, |s| {
            println!("{:>4}s {s}", from.elapsed().as_secs())
        });
        println!(
            "{:>4}s checked again\n{:#}",
            from.elapsed().as_secs(),
            still.unwrap()
        );
    }
}
