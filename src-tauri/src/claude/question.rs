//! What Claude is given of a PR: the facts, the description, and as much of the diff as fits.

use super::{name, s};
use serde_json::{Value, json};

/// Characters of diff in one call. What does not fit is named as unread, never dropped in silence.
const LIMIT: usize = 400_000;

/// Code first, then tests, docs and generated files, so whatever is left out matters least.
fn order(path: &str) -> u8 {
    let file = path.rsplit('/').next().unwrap_or(path);
    if file.ends_with(".lock")
        || file.ends_with("-lock.json")
        || file.ends_with("-lock.yaml")
        || file.ends_with(".snap")
        || file.ends_with(".svg")
    {
        3
    } else if file.ends_with(".md") || file.ends_with(".mdx") {
        2
    } else if path.contains("__test") || file.contains(".spec.") || file.contains(".test.") {
        1
    } else {
        0
    }
}

/// The patch with the new side's line numbers, which is how Claude points at a place.
fn numbered(patch: &str) -> String {
    let mut out = String::with_capacity(patch.len() * 5 / 4);
    let mut n = 0u64;
    for l in patch.lines() {
        if let Some(rest) = l.strip_prefix("@@ -") {
            let start = rest.split('+').nth(1).unwrap_or("1");
            let digits: String = start.chars().take_while(char::is_ascii_digit).collect();
            n = digits.parse::<u64>().unwrap_or(1).saturating_sub(1);
            out.push_str(l);
        } else if l.starts_with('\\') {
            continue;
        } else if let Some(gone) = l.strip_prefix('-') {
            out.push_str("-     | ");
            out.push_str(gone);
        } else {
            n += 1;
            let mark = if l.starts_with('+') { '+' } else { ' ' };
            out.push_str(&format!("{mark}{n:5}| {}", l.get(1..).unwrap_or("")));
        }
        out.push('\n');
    }
    out
}

/// The question for one PR, and the files that are not in it.
pub fn question(pr: &Value, files: &[Value], own: bool) -> (String, Vec<Value>) {
    let mut sorted: Vec<&Value> = files.iter().collect();
    sorted.sort_by_key(|f| order(s(&f["path"])));
    let (mut left, mut unread, mut diff) = (LIMIT, Vec::new(), String::new());
    for f in sorted {
        let changed = f["add"].as_u64().unwrap_or(0) + f["del"].as_u64().unwrap_or(0);
        diff.push_str(&format!(
            "### {} (+{} -{})",
            s(&f["path"]),
            f["add"],
            f["del"]
        ));
        let mut skip = |why: &str| unread.push(json!({ "path": f["path"], "why": why }));
        match f["patch"].as_str() {
            None if changed > 0 => {
                skip("text");
                diff.push_str(
                    " [GitHub gives no text for this file, so it is not shown to you]\n\n",
                );
            }
            None => diff.push_str(" [no changed lines]\n\n"),
            Some(patch) => {
                let text = numbered(patch);
                if text.len() > left {
                    skip("long");
                    diff.push_str(" [not shown to you]\n\n");
                } else {
                    left -= text.len();
                    diff.push('\n');
                    diff.push_str(&text);
                    diff.push('\n');
                }
            }
        }
    }
    let whose = if own {
        "This is the reader's own PR."
    } else {
        "The reader has been asked to review this PR."
    };
    let body: String = s(&pr["body"]).chars().take(6000).collect();
    let text = format!(
        "{whose}\n\n<facts>\nPR: {}\nTitle: {}\nSize: +{} -{} in {} files\nBranch goes into: {}\n</facts>\n\n<description>\n{body}\n</description>\n\n<diff>\n{diff}</diff>",
        name(pr),
        s(&pr["title"]),
        pr["additions"],
        pr["deletions"],
        pr["changedFiles"],
        s(&pr["baseRefName"]),
    );
    (text, unread)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pr() -> Value {
        json!({ "repository": { "name": "web" }, "number": 7, "title": "t", "body": "b", "headRefOid": "one", "baseRefName": "main" })
    }

    #[test]
    fn numbers_are_those_of_the_new_side() {
        assert_eq!(
            numbered("@@ -5,2 +9,3 @@ x\n a\n-b\n+c\n+d"),
            "@@ -5,2 +9,3 @@ x\n     9| a\n-     | b\n+   10| c\n+   11| d\n"
        );
    }

    #[test]
    fn what_claude_does_not_see_is_named() {
        let long = format!("@@ -0,0 +1 @@\n+{}", "x".repeat(LIMIT));
        let files = [
            json!({ "path": "README.md", "add": 1, "del": 0, "patch": long }),
            json!({ "path": "a.ts", "add": 1, "del": 0, "patch": "@@ -0,0 +1 @@\n+ok" }),
            json!({ "path": "bun.lock", "add": 9, "del": 0, "patch": null }),
        ];
        let (text, unread) = question(&pr(), &files, false);
        assert_eq!(
            unread,
            [
                json!({ "path": "README.md", "why": "long" }),
                json!({ "path": "bun.lock", "why": "text" })
            ]
        );
        assert!(text.contains("+    1| ok"));
    }
}
