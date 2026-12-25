//! Compares two versions of a PR's own changes. A merge from main moves lines and changes the code around them,
//! but not what the author changed.

use serde_json::Value;
use std::collections::BTreeMap;

#[derive(PartialEq)]
struct Line {
    /// `+`, `-`, a space, or `@` between two parts of the file.
    kind: char,
    text: String,
    /// Its number in the new file. 0 for one that is not there.
    new: u64,
}

fn lines(patch: &str) -> Vec<Line> {
    let mut out: Vec<Line> = Vec::new();
    let mut n = 0;
    // Not `lines()`, which would hide a changed line ending.
    for l in patch.split('\n') {
        let kind = l.chars().next().unwrap_or(' ');
        if kind == '\\' {
            // Says that the line before ends without a line break, which can be the whole change.
            if let Some(last) = out.last_mut() {
                last.text.push_str("\n\\");
            }
            continue;
        }
        if kind == '@' {
            let start = l.split('+').nth(1).unwrap_or("1");
            let digits: String = start.chars().take_while(char::is_ascii_digit).collect();
            n = digits.parse::<u64>().unwrap_or(1).saturating_sub(1);
        } else if kind != '-' {
            n += 1;
        }
        out.push(Line {
            kind,
            text: if kind == '@' {
                ""
            } else {
                l.get(1..).unwrap_or("")
            }
            .into(),
            new: if matches!(kind, '@' | '-') { 0 } else { n },
        });
    }
    out
}

/// Where each block of changed lines starts and ends.
fn blocks(all: &[Line]) -> Vec<(usize, usize)> {
    let mut out: Vec<(usize, usize)> = Vec::new();
    for (i, l) in all.iter().enumerate() {
        match out.last_mut() {
            _ if !matches!(l.kind, '+' | '-') => {}
            Some((_, end)) if *end == i => *end += 1,
            _ => out.push((i, i + 1)),
        }
    }
    out
}

/// The lines that stay around a block, going away from it.
fn around(all: &[Line], (from, to): (usize, usize)) -> [Vec<&Line>; 2] {
    let same = |l: &&Line| l.kind == ' ';
    [
        all[..from].iter().rev().take_while(same).collect(),
        all[to..].iter().take_while(same).collect(),
    ]
}

/// Where the lines of one file went. `None` for a line that cannot be followed.
type Moves = BTreeMap<u64, Option<u64>>;

/// Pairs the blocks of two versions of a patch. `None` when the author changed something. The lines right above
/// and below a block must be the same too: git merges on its own only when they are, and otherwise a person did.
fn follow(was: &str, now: &str) -> Option<Moves> {
    let (was, now) = (lines(was), lines(now));
    let (old, new) = (blocks(&was), blocks(&now));
    if old.len() != new.len() {
        return None;
    }
    let mut moves: Moves = was.iter().map(|l| (l.new, None)).collect();
    moves.remove(&0);
    for (a, b) in old.into_iter().zip(new) {
        let (x, y) = (&was[a.0..a.1], &now[b.0..b.1]);
        if x.len() != y.len()
            || x.iter()
                .zip(y)
                .any(|(x, y)| (x.kind, &x.text) != (y.kind, &y.text))
        {
            return None;
        }
        moves.extend(
            x.iter()
                .zip(y)
                .filter(|(x, _)| x.new > 0)
                .map(|(x, y)| (x.new, Some(y.new))),
        );
        for (x, y) in around(&was, a).iter().zip(&around(&now, b)) {
            if x.first().map(|l| &l.text) != y.first().map(|l| &l.text) {
                return None;
            }
            let still = x.iter().zip(y).take_while(|(x, y)| x.text == y.text);
            moves.extend(still.map(|(x, y)| (x.new, Some(y.new))));
        }
    }
    Some(moves)
}

/// The same changes by the author, in other places.
#[derive(Debug, PartialEq)]
pub struct Same {
    moves: BTreeMap<String, Moves>,
    /// GitHub gave no text for a file, such as a picture, so nobody can tell whether it changed.
    pub unsure: bool,
}

/// Compares the files of a PR at two commits. `None` when the author's own changes differ.
pub fn same(was: &str, now: &str) -> Option<Same> {
    let read = |text| serde_json::from_str::<Vec<Value>>(text).ok();
    let (was, now) = (read(was)?, read(now)?);
    if was.len() != now.len() {
        return None;
    }
    let mut same = Same {
        moves: BTreeMap::new(),
        unsure: false,
    };
    for (a, b) in was.iter().zip(&now) {
        if ["path", "status", "add", "del"]
            .iter()
            .any(|k| a[k] != b[k])
        {
            return None;
        }
        match (a["patch"].as_str(), b["patch"].as_str()) {
            (Some(x), Some(y)) => {
                let path = a["path"].as_str()?.to_string();
                same.moves.insert(path, follow(x, y)?);
            }
            (None, None) => {
                same.unsure |= a["status"] != "renamed" || a["add"] != 0 || a["del"] != 0
            }
            _ => return None,
        }
    }
    Some(same)
}

impl Same {
    /// Moves what Claude said to where its lines are now. `None` when a line it points at is gone.
    pub fn place(&self, places: &mut Value) -> Option<()> {
        let Some(list) = places.as_array_mut() else {
            return Some(());
        };
        let all = std::mem::take(list);
        for mut p in all {
            let file = p["path"].as_str().and_then(|f| self.moves.get(f));
            // A place that never was in the diff is not shown, and must not start to be.
            let Some(((file, line), to)) =
                (file.zip(p["line"].as_u64())).and_then(|(f, l)| Some(((f, l), f.get(&l)?)))
            else {
                continue;
            };
            let to = (*to)?;
            // Every line of it must have moved along, or the answer is partly about other code.
            let more = p["lines"].as_u64().unwrap_or(1).max(1) - 1;
            let mut rest = file.range(line..=line.saturating_add(more));
            if rest.any(|(l, now)| *now != Some(to + l - line)) {
                return None;
            }
            p["line"] = to.into();
            list.push(p);
        }
        Some(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const WAS: &str = "@@ -10,6 +10,7 @@ fn a\n one\n two\n three\n+mine\n four\n five\n six";

    fn files(patch: &str) -> String {
        json!([{ "path": "a.ts", "status": "modified", "add": 1, "del": 0, "patch": patch }])
            .to_string()
    }
    fn same_as_was(now: &str) -> bool {
        same(&files(WAS), &files(now)).is_some()
    }

    #[test]
    fn a_merge_from_main_moves_lines_and_changes_what_is_further_away() {
        assert!(same_as_was(
            &WAS.replace("@@ -10,6 +10,7 @@ fn a", "@@ -50,6 +50,7 @@ fn b")
        ));
        assert!(same_as_was(
            &WAS.replace(" one", " main's")
                .replace(" six", " also main's")
        ));
    }

    #[test]
    fn a_change_by_the_author_is_never_the_same() {
        for (what, now) in [
            ("edited", WAS.replace("+mine", "+yours")),
            ("indented", WAS.replace("+mine", "+ mine")),
            ("line ending", WAS.replace("+mine", "+mine\r")),
            ("one more", WAS.replace("+mine", "+mine\n+more")),
            ("taken back", WAS.replace("+mine\n", "")),
            ("removed below", WAS.replace(" five", "-five")),
            ("moved down", WAS.replace("+mine\n four", " four\n+mine")),
            ("next to a conflict", WAS.replace(" three", " main's")),
            (
                "another place",
                format!("{WAS}\n@@ -90,1 +91,2 @@\n z\n+two"),
            ),
            (
                "no last line break",
                format!("{WAS}\n+end\n\\ No newline at end of file"),
            ),
        ] {
            assert!(!same_as_was(&now), "{what}");
        }
        let end = |last: &str| files(&format!("@@ -1 +1,2 @@\n a\n+b{last}"));
        assert_eq!(same(&end(""), &end("\n\\ No newline at end of file")), None);
        let two = |a: &str, b: &str| {
            files(&format!(
                "@@ -1,1 +1,2 @@\n a\n+{a}\n@@ -9,1 +10,2 @@\n a\n+{b}"
            ))
        };
        assert_eq!(same(&two("x", "y"), &two("y", "x")), None);
        let other = files(WAS).replace("a.ts", "b.ts");
        assert_eq!(same(&files(WAS), &other), None);
        assert_eq!(same(&files(WAS), "[]"), None);
    }

    #[test]
    fn what_claude_pointed_at_moves_along() {
        let now = WAS
            .replace("@@ -10,6 +10,7 @@", "@@ -50,6 +50,7 @@")
            .replace(" six", " main's");
        let s = same(&files(WAS), &files(&now)).unwrap();
        let place = |line: u64| {
            let mut p = json!([{ "path": "a.ts", "line": line, "why": "w" }]);
            s.place(&mut p).map(|()| p[0]["line"].as_u64())
        };
        assert_eq!(place(13), Some(Some(53)));
        assert_eq!(place(10), Some(Some(50)));
        // Not in the diff before, so not after.
        assert_eq!(place(53), Some(None));
        // Main changed the very line, so the answer is about code that is gone.
        assert_eq!(place(16), None);
        let long = |lines: u64| {
            let mut p = json!([{ "path": "a.ts", "line": 13, "lines": lines }]);
            s.place(&mut p).is_some()
        };
        assert!(long(3) && !long(4));
    }
}
