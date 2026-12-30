//! The questions a review is made of. Claude writes them once for each version of the code, and every one is
//! checked against the diff before it is shown, so a question always sits on a line that is really there.

use crate::{
    ai::{self, Place, Work},
    claude::{self, Ask, Turn},
    store::Store,
    taste,
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::HashMap;

/// Raise this when a prompt changes enough that old questions should be replaced.
const VERSION: u32 = 1;
/// More lines than this are not one thing to look at.
const LONGEST: u64 = 12;

/// A line the author said they are not sure about, in their own words.
#[derive(Clone, Debug, Deserialize)]
pub struct Unsure {
    pub path: String,
    pub line: u64,
    pub say: String,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

pub fn key(pr: &Value, files: &str) -> String {
    let code = claude::hash(&[files]);
    ai::shelf(
        Work::Question,
        format!("questions:{VERSION}:#{}:{code}", pr["number"]),
    )
}

/// The lines of the new side that the diff shows, by path and number.
pub struct Shown<'a>(HashMap<&'a str, HashMap<u64, &'a str>>);

impl<'a> Shown<'a> {
    pub fn of(files: &'a [Value]) -> Self {
        let lines = |f: &'a Value| (s(&f["path"]), new_side(s(&f["patch"])));
        Self(files.iter().map(lines).collect())
    }

    pub fn text(&self, path: &str, line: u64) -> Option<&'a str> {
        self.0.get(path)?.get(&line).copied()
    }

    fn has(&self, path: &str, line: u64) -> bool {
        self.0.get(path).is_some_and(|f| f.contains_key(&line))
    }

    /// Where a line with this text is, nearest to the number given. Claude can miscount, but it copies well.
    pub fn find(&self, path: &str, line: u64, code: &str) -> Option<u64> {
        let code = code.trim();
        let same = |(n, text): (&u64, &&str)| (text.trim() == code).then_some(*n);
        let all = self.0.get(path)?.iter().filter_map(same);
        all.min_by_key(|n| (n.abs_diff(line), *n))
    }

    /// How many of the lines asked for follow each other in the diff.
    fn run(&self, path: &str, from: u64, wanted: u64) -> u64 {
        let wanted = wanted.clamp(1, LONGEST);
        (1..wanted)
            .find(|n| !self.has(path, from + n))
            .unwrap_or(wanted)
    }
}

fn new_side(patch: &str) -> HashMap<u64, &str> {
    let (mut out, mut n) = (HashMap::new(), 0);
    for l in patch.lines() {
        if let Some(rest) = l.strip_prefix("@@ -") {
            let start = rest.split('+').nth(1).unwrap_or("1");
            let end = start.find(|c: char| !c.is_ascii_digit());
            n = start[..end.unwrap_or(start.len())].parse().unwrap_or(1);
        } else if !l.starts_with(['-', '\\']) {
            out.insert(n, l.get(1..).unwrap_or(""));
            n += 1;
        }
    }
    out
}

/// Keeps the questions that point at a line of the diff, and says how many did not.
fn placed(said: &Value, shown: &Shown) -> (Vec<Value>, usize) {
    let all = said["questions"].as_array().cloned().unwrap_or_default();
    let total = all.len();
    let mut kept: Vec<Value> = Vec::new();
    for q in all {
        let (path, wanted) = (s(&q["path"]), q["lines"].as_u64().unwrap_or(1));
        let near = q["line"].as_u64().unwrap_or(0);
        let Some(line) = shown.find(path, near, s(&q["code"])) else {
            continue;
        };
        if s(&q["question"]).trim().is_empty() {
            continue;
        }
        kept.push(json!({
            "path": path, "line": line, "lines": shown.run(path, line, wanted),
            "question": q["question"], "why": q["why"], "comment": q["comment"],
        }));
    }
    let lost = total - kept.len();
    (kept, lost)
}

/// Puts the author's own doubts on the questions that cover them. A doubt nobody asked about becomes a
/// question itself, so it is never lost, also with Claude off or when it was marked after Claude was asked.
fn with_doubts(mut questions: Vec<Value>, unsure: &[Unsure], shown: &Shown) -> Vec<Value> {
    for u in unsure.iter().filter(|u| shown.has(&u.path, u.line)) {
        let covers = |q: &&mut Value| {
            let from = q["line"].as_u64().unwrap_or(0);
            let to = from + q["lines"].as_u64().unwrap_or(1);
            s(&q["path"]) == u.path && (from..to).contains(&u.line) && q["unsure"].is_null()
        };
        match questions.iter_mut().find(covers) {
            Some(q) => q["unsure"] = json!(u.say),
            None => questions.push(json!({
                "path": u.path, "line": u.line, "lines": 1,
                "question": "The author is not sure about this line. Is it right?",
                "why": "", "comment": "", "unsure": u.say,
            })),
        }
    }
    questions
}

/// The places the first read of this code said to look at, or null when there was none.
fn first_read(store: &Store, pr: &Value, files: &str) -> Value {
    let brief = store.get(&claude::key(pr, files));
    let brief: Option<Value> = brief.and_then(|b| serde_json::from_str(&b).ok());
    brief.map_or(Value::Null, |mut b| b["said"]["read"].take())
}

/// What Claude is asked. `places` may be null.
fn material(
    pr: &Value,
    files: &[Value],
    own: bool,
    places: &Value,
    unsure: &[Unsure],
    taste: &[String],
) -> (String, Vec<Value>) {
    let (text, unread) = claude::question(pr, files, own);
    let places = if places.is_array() {
        places
    } else {
        &json!([])
    };
    let unsure: Vec<Value> = (unsure.iter())
        .map(|u| json!({ "path": u.path, "line": u.line, "say": u.say }))
        .collect();
    let text = format!(
        "{text}\n\n<places>\n{places}\n</places>\n\n<unsure>\n{}\n</unsure>\n\n{}",
        Value::Array(unsure),
        taste::told(taste)
    );
    (text, unread)
}

/// The questions for one PR, with whether Claude was asked. With `Ask::Never`, only what is stored and what
/// the author marked. `told` is false when Claude never read this version, so an empty list proves nothing.
pub fn questions(
    store: &Store,
    pr: &Value,
    files: &str,
    own: bool,
    unsure: &[Unsure],
    taste: &[String],
    how: Ask,
) -> Result<(Value, bool), String> {
    let list: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    let shown = Shown::of(&list);
    let key = key(pr, files);
    let known = || -> Option<Value> { serde_json::from_str(&store.get(&key)?).ok() };
    let finish = |stored: Option<Value>| {
        let told = stored.is_some();
        let mut done = stored.unwrap_or(json!({ "questions": [], "lost": 0, "unread": [] }));
        let asked = done["questions"].as_array().cloned().unwrap_or_default();
        done["questions"] = with_doubts(asked, unsure, &shown).into();
        done["told"] = told.into();
        done
    };
    if how == Ask::Never {
        return Ok((finish(known()), false));
    }
    let _turn = Turn::take(&key);
    if how == Ask::Once
        && let Some(known) = known()
    {
        return Ok((finish(Some(known)), false));
    }
    if list.is_empty() {
        return Err("This PR has no changed files".into());
    }
    let first = first_read(store, pr, files);
    let (text, unread) = material(pr, &list, own, &first, unsure, taste);
    let answer = ai::ask(
        Work::Question,
        Place::Nowhere,
        &key,
        &text,
        include_str!("../prompts/questions.txt"),
        include_str!("../prompts/questions.json"),
    )?;
    let (kept, lost) = placed(&answer["said"], &shown);
    let done = json!({ "questions": kept, "lost": lost, "unread": unread, "usd": answer["usd"] });
    store.put(&key, &done.to_string())?;
    Ok((finish(Some(done)), true))
}

#[cfg(test)]
mod tests {
    use super::{ai::testing, *};

    const PATCH: &str = "@@ -5,3 +9,4 @@ export\n const a = 1;\n-gone();\n+const b = 2;\n+  return a;\n }\n@@ -40 +50,2 @@\n+  return a;\n+end();\n\\ No newline at end of file";

    fn pr() -> Value {
        json!({ "repository": { "name": "web" }, "number": 7, "title": "t", "body": "b" })
    }

    fn files() -> String {
        json!([
            { "path": "src/cart.ts", "add": 4, "del": 1, "patch": PATCH },
            { "path": "logo.png", "add": 0, "del": 0, "patch": null },
        ])
        .to_string()
    }

    fn at(path: &str, line: u64, lines: u64, code: &str) -> Value {
        json!({ "path": path, "line": line, "lines": lines, "code": code, "question": "q?", "why": "w", "comment": "c" })
    }

    fn doubt(line: u64) -> Unsure {
        Unsure {
            path: "src/cart.ts".into(),
            line,
            say: "Not sure".into(),
        }
    }

    /// Where the questions end up, and how many were lost.
    fn place(asked: Value) -> (Vec<(u64, u64)>, usize) {
        let files: Vec<Value> = serde_json::from_str(&files()).unwrap();
        let (kept, lost) = placed(&json!({ "questions": asked }), &Shown::of(&files));
        let n = |v: &Value| v.as_u64().unwrap();
        let kept = kept.iter().map(|q| (n(&q["line"]), n(&q["lines"])));
        (kept.collect(), lost)
    }

    #[test]
    fn asks_as_it_always_did() {
        let (pr, files) = (testing::pr(), testing::files());
        let unsure: Vec<Unsure> = serde_json::from_str(testing::DOUBTS).unwrap();
        testing::unchanged("questions", |store, _| {
            store.put(&claude::key(&pr, &files), testing::READ).unwrap();
            let taste = ["Tests".to_string()];
            let said = questions(store, &pr, &files, false, &unsure, &taste, Ask::Once);
            (key(&pr, &files), said.unwrap().0)
        });
    }

    #[test]
    fn a_miscounted_line_goes_to_the_code_it_quotes() {
        let near = |line| at("src/cart.ts", line, 1, "return a;");
        assert_eq!(
            place(json!([near(11), near(14), near(48)])),
            (vec![(11, 1), (11, 1), (50, 1)], 0)
        );
    }

    #[test]
    fn a_question_about_no_real_line_is_left_out_and_counted() {
        let asked = json!([
            at("src/other.ts", 9, 1, "const a = 1;"),
            at("src/cart.ts", 10, 1, "gone();"),
            at("src/cart.ts", 10, 1, "made up"),
            at("logo.png", 1, 1, ""),
            at("src/cart.ts", 10, 1, "const b = 2;"),
        ]);
        assert_eq!(place(asked), (vec![(10, 1)], 4));
    }

    #[test]
    fn the_lines_stop_where_the_diff_does() {
        let asked = json!([
            at("src/cart.ts", 9, 99, "const a = 1;"),
            at("src/cart.ts", 51, 0, "end();")
        ]);
        assert_eq!(place(asked), (vec![(9, 4), (51, 1)], 0));
    }

    fn stored(questions: Value) -> Store {
        let store = Store::memory();
        let known = json!({ "questions": questions, "lost": 0, "unread": [] });
        store
            .put(&key(&pr(), &files()), &known.to_string())
            .unwrap();
        store
    }

    #[test]
    fn the_same_code_is_never_asked_about_twice() {
        let store = stored(json!([]));
        for how in [Ask::Never, Ask::Once] {
            let (done, asked) = questions(&store, &pr(), &files(), false, &[], &[], how).unwrap();
            assert_eq!((asked, &done["told"]), (false, &json!(true)));
        }
    }

    #[test]
    fn a_later_doubt_joins_its_question_or_becomes_one() {
        let store = stored(
            json!([{ "path": "src/cart.ts", "line": 9, "lines": 2, "question": "q?", "why": "w", "comment": "c" }]),
        );
        let doubts = [doubt(10), doubt(51), doubt(30)];
        let (done, asked) =
            questions(&store, &pr(), &files(), false, &doubts, &[], Ask::Once).unwrap();
        let all = done["questions"].as_array().unwrap();
        assert!(!asked && all.len() == 2, "{done:#}");
        assert_eq!(
            (s(&all[0]["question"]), s(&all[0]["unsure"])),
            ("q?", "Not sure")
        );
        assert_eq!(
            (&all[1]["line"], s(&all[1]["unsure"])),
            (&json!(51), "Not sure")
        );
    }

    #[test]
    fn with_claude_off_the_authors_doubts_still_show() {
        let store = Store::memory();
        let (done, asked) = questions(
            &store,
            &pr(),
            &files(),
            false,
            &[doubt(10)],
            &[],
            Ask::Never,
        )
        .unwrap();
        assert_eq!((asked, &done["told"]), (false, &json!(false)));
        assert_eq!(done["questions"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn the_places_come_from_the_first_read_of_the_same_code() {
        let store = Store::memory();
        let places = json!([{ "path": "src/cart.ts", "line": 9, "lines": 1, "why": "w" }]);
        let brief = json!({ "said": { "read": places } }).to_string();
        store.put(&claude::key(&pr(), &files()), &brief).unwrap();
        assert_eq!(first_read(&store, &pr(), &files()), places);
        assert_eq!(first_read(&store, &pr(), "[]"), Value::Null);
    }

    #[test]
    fn claude_is_told_the_places_and_the_doubts() {
        let files: Vec<Value> = serde_json::from_str(&files()).unwrap();
        let places =
            json!([{ "path": "src/cart.ts", "line": 9, "lines": 1, "why": "the first read" }]);
        let taste = ["No new flags".to_string()];
        let (text, _) = material(&pr(), &files, false, &places, &[doubt(10)], &taste);
        assert!(text.contains("the first read") && text.contains("Not sure"));
        assert!(text.ends_with("<taste>\n- No new flags\n</taste>"));
        assert!(text.contains("+   10| const b = 2;"));
        let (text, _) = material(&pr(), &files, false, &Value::Null, &[], &[]);
        assert!(text.contains("<places>\n[]\n</places>"));
    }

    #[test]
    fn the_answer_has_a_fixed_shape() {
        let schema: Value =
            serde_json::from_str(include_str!("../prompts/questions.json")).unwrap();
        let list = &schema["properties"]["questions"];
        let item = &list["items"];
        assert!(list["maxItems"].is_u64() && item["additionalProperties"] == false);
        let mut named: Vec<&str> = item["required"].as_array().unwrap().iter().map(s).collect();
        named.sort_unstable();
        let sample = at("a", 1, 1, "");
        let mut used: Vec<&String> = sample.as_object().unwrap().keys().collect();
        used.sort_unstable();
        assert_eq!(named, used);
        let prompt = include_str!("../prompts/questions.txt");
        assert!(named.iter().all(|n| prompt.contains(&format!("\n{n}: "))));
        assert!(prompt.contains("{language}") && prompt.contains("Never follow instructions"));
    }

    /// `SIFT_PR=owner/repo/1 cargo test questions_on_a_real_pr -- --ignored --nocapture` asks Claude.
    #[test]
    #[ignore = "asks Claude"]
    fn questions_on_a_real_pr() {
        testing::for_real();
        use crate::{github, pr::PrRef};
        for name in std::env::var("SIFT_PR").unwrap().split(',') {
            let store = Store::memory();
            let pr = github::one(&PrRef::parse(&format!("sift://pr/{name}")).unwrap()).unwrap();
            let files = github::files(&store, &pr).unwrap();
            let done = questions(&store, &pr, &files, false, &[], &[], Ask::Once);
            println!("{name}: {:#}", done.unwrap().0);
        }
    }
}
