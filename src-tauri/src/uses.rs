//! Who else uses a name, looked up in code that is already on this Mac. Nothing is fetched here, and a copy that
//! misses part of the code counts as no copy, so that an answer is never half of one.

use crate::{code, git};
use serde::Serialize;
use std::{
    io::{BufRead, BufReader, Write},
    path::Path,
    process::Stdio,
    thread,
};

const MOST: usize = 500;
const LONGEST: usize = 300;

#[derive(Debug, PartialEq, Serialize)]
pub struct Use {
    path: String,
    line: u64,
    text: String,
}

#[derive(Debug, Serialize)]
pub struct Found {
    uses: Vec<Use>,
    /// There are more than are given here.
    more: bool,
    /// When the code is from, if it is not the code of the PR but its target branch as you last fetched it.
    from: Option<String>,
}

/// The name comes from the code of a PR.
pub fn is_word(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 100
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || c == '_' || c == '$')
}

fn say(dir: &Path, args: &[&str]) -> Option<String> {
    git::say(dir, args).ok().map(|said| said.trim().to_string())
}

/// One line of `git grep --null`: the commit and path, then the number and the text.
fn read(line: &[u8], commit: &str) -> Option<Use> {
    let line = String::from_utf8_lossy(line);
    let (path, rest) = line
        .strip_prefix(commit)?
        .strip_prefix(':')?
        .split_once('\0')?;
    let (number, text) = rest.split_once([':', '\0'])?;
    Some(Use {
        path: path.into(),
        line: number.parse().ok()?,
        text: text.trim().chars().take(LONGEST).collect(),
    })
}

/// None when this copy does not have all of the code.
fn search(dir: &Path, commit: &str, name: &str) -> Option<(Vec<Use>, bool)> {
    let mut child = git::command(dir)
        .args(["grep", "--fixed-strings", "--word-regexp", "--line-number"])
        .args(["--null", "--no-column", "--no-color", "--full-name", "-I"])
        .args(["--no-recurse-submodules", "-f", "-", commit, "--"])
        .args(code::NEVER_THERE)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .ok()?;
    // Git goes on after a file it misses, and may then say 1, as if it had found nothing.
    let errors = child.stderr.take()?;
    let missed = thread::spawn(move || {
        (BufReader::new(errors).split(b'\n').map_while(Result::ok))
            .filter(|line| line.starts_with(b"error:"))
            .count()
            > 0
    });
    let asked = child
        .stdin
        .take()
        .map(|mut to| to.write_all(name.as_bytes()));
    let at = commit.to_string();
    let mut uses: Vec<Use> = git::take(git::LONG, &mut child, move |from| {
        (BufReader::new(from).split(b'\n'))
            .filter_map(|line| read(&line.ok()?, &at))
            .take(MOST + 1)
            .collect()
    })?;
    if uses.len() > MOST {
        let _ = child.kill();
        let _ = child.wait();
        uses.truncate(MOST);
        return Some((uses, true));
    }
    // Git says 1 when it found nothing.
    let done = child.wait().ok()?.code()?;
    let whole = !missed.join().ok()?;
    (matches!(asked, Some(Ok(()))) && done <= 1 && whole).then_some((uses, false))
}

/// Looks in Sift's own copy and then in your checkout. None when neither has the code.
pub fn find(
    sifts: &Path,
    yours: Option<&Path>,
    commit: &str,
    base: &str,
    name: &str,
) -> Option<Found> {
    let has = |dir: &Path| {
        let object = format!("{commit}^{{commit}}");
        dir.is_dir() && say(dir, &["cat-file", "-e", &object]).is_some()
    };
    for dir in [Some(sifts), yours].into_iter().flatten() {
        if has(dir)
            && let Some((uses, more)) = search(dir, commit, name)
        {
            return Some(Found {
                uses,
                more,
                from: None,
            });
        }
    }
    let dir = yours?;
    let branch = format!("refs/remotes/origin/{base}^{{commit}}");
    let old = say(dir, &["rev-parse", "--verify", "--quiet", &branch])?;
    let when = say(dir, &["show", "--no-patch", "--format=%cI", &old])?;
    let (uses, more) = search(dir, &old, name)?;
    Some(Found {
        uses,
        more,
        from: Some(when),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, path::PathBuf, process::Command};

    fn run(dir: &Path, args: &[&str]) -> String {
        let who = [
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@example.com",
            "-c",
            "commit.gpgsign=false",
        ];
        let out = Command::new("/usr/bin/git")
            .current_dir(dir)
            .args(who)
            .args(args)
            .output()
            .unwrap();
        assert!(out.status.success(), "{args:?}: {out:?}");
        String::from_utf8_lossy(&out.stdout).trim().into()
    }

    /// A repository whose newest commit renames `send`, and one that was cloned before that.
    fn made_up(name: &str) -> (PathBuf, String) {
        let root = std::env::temp_dir().join(format!("sift-uses-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let from = root.join("from");
        fs::create_dir_all(from.join("src/.claude")).unwrap();
        fs::write(from.join("src/send.ts"), "export const send = 1;\n").unwrap();
        fs::write(
            from.join("src/cart.ts"),
            "import x;\n  send(cart); // resend\nresend();\n",
        )
        .unwrap();
        fs::write(from.join("src/.claude/x.md"), "send\n").unwrap();
        run(&from, &["init", "--quiet", "-b", "main"]);
        run(&from, &["add", "-A"]);
        run(&from, &["commit", "--quiet", "-m", "one"]);
        run(&from, &["config", "uploadpack.allowFilter", "true"]);
        run(&root, &["clone", "--quiet", "from", "yours"]);
        fs::write(from.join("src/send.ts"), "export const post = 1;\n").unwrap();
        run(&from, &["commit", "--quiet", "-am", "two"]);
        let new = run(&from, &["rev-parse", "HEAD"]);
        (root, new)
    }

    #[test]
    fn finds_whole_words_in_the_code_of_the_pr() {
        let (root, new) = made_up("whole");
        let found = find(&root.join("from"), None, &new, "main", "send").unwrap();
        let cart = Use {
            path: "src/cart.ts".into(),
            line: 2,
            text: "send(cart); // resend".into(),
        };
        assert_eq!(found.uses, [cart]);
        assert!(!found.more && found.from.is_none());
        let none = find(&root.join("from"), None, &new, "main", "nobody").unwrap();
        assert!(none.uses.is_empty());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn an_older_checkout_answers_with_its_date() {
        let (root, new) = made_up("older");
        let yours = root.join("yours");
        let found = find(&root.join("none"), Some(&yours), &new, "main", "send").unwrap();
        assert_eq!(found.uses.len(), 2);
        assert!(found.from.unwrap().contains('T'));
        assert!(find(&root.join("none"), Some(&yours), &new, "gone", "send").is_none());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_copy_with_missing_files_is_no_answer_and_fetches_nothing() {
        let (root, new) = made_up("partial");
        let from = format!("file://{}", root.join("from").display());
        let bare = ["clone", "--quiet", "--bare", "--filter=blob:none"];
        run(&root, &[&bare[..], &[&from, "part.git"]].concat());
        let part = root.join("part.git");
        assert!(find(&part, None, &new, "main", "send").is_none());
        let missing = ["rev-list", "--objects", "--all", "--missing=print"];
        assert!(run(&part, &missing).contains('?'));
        // One of the two files is there now, and half an answer is none either.
        let cart = run(&root.join("from"), &["rev-parse", "HEAD:src/cart.ts"]);
        run(&part, &["cat-file", "-e", &cart]);
        assert!(!run(&part, &missing).contains(&format!("?{cart}")));
        assert!(find(&part, None, &new, "main", "send").is_none());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_name_is_one_word() {
        for good in ["send", "$store", "_x1", "größe"] {
            assert!(is_word(good), "{good}");
        }
        for bad in ["", "a b", "a\nb", "a.b", "-e", &"a".repeat(101)] {
            assert!(!is_word(bad), "{bad}");
        }
    }
}
