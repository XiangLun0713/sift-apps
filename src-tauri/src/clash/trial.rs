//! Merges two PRs into their branch one after the other, in Sift's own copy of the repository. Nothing is laid out as
//! files, and nothing goes back to GitHub.
//!
//! Git needs the history to find where a PR left its branch. That can be a very large download, so GitHub is asked for
//! that one commit instead, and the few commits of a trial are tied together by hand.

use crate::code;
use std::path::Path;

/// `git merge-tree --write-tree` came with this version.
const OLDEST: (u32, u32) = (2, 38);

/// One PR: its newest commit, and the one where it left the branch.
#[derive(Clone, Debug, PartialEq)]
pub struct Side {
    pub head: String,
    pub fork: String,
}

fn new_enough(said: &str) -> bool {
    let number = said.split_whitespace().nth(2).unwrap_or_default();
    let mut parts = number.split('.').map_while(|p| p.parse::<u32>().ok());
    (parts.next().unwrap_or(0), parts.next().unwrap_or(0)) >= OLDEST
}

pub fn can(dir: &Path) -> Result<(), String> {
    let said = code::git(dir, &["--version"])?;
    if new_enough(&said) {
        return Ok(());
    }
    Err(format!(
        "{said} cannot merge without files. Update the Command Line Tools"
    ))
}

/// A commit with the files of another one, and only these parents.
fn tie(dir: &Path, files: &str, parents: &[&str]) -> Result<String, String> {
    let tree = format!("{files}^{{tree}}");
    let who = ["-c", "user.name=Sift", "-c", "user.email=sift@example.com"];
    let mut args = [&who[..], &["commit-tree", &tree, "-m", "trial"]].concat();
    for p in parents {
        args.extend(["-p", p]);
    }
    code::git(dir, &args)
}

enum Merge {
    Clean(String),
    Clash(Vec<String>),
}

fn merge(dir: &Path, into: &str, from: &str) -> Result<Merge, String> {
    let out = code::command(dir)?
        .args(["merge-tree", "--write-tree", "--name-only"])
        .args(["--no-messages", "-z", into, from])
        .output()
        .map_err(|e| e.to_string())?;
    let said = String::from_utf8_lossy(&out.stdout);
    let mut said = said.split('\0').filter(|p| !p.is_empty());
    let tree = said.next().unwrap_or_default().trim().to_string();
    match out.status.code() {
        Some(0) if !tree.is_empty() => Ok(Merge::Clean(tree)),
        // Git says 1 for a clash, and something else when it could not try.
        Some(1) if !tree.is_empty() => Ok(Merge::Clash(said.map(str::to_string).collect())),
        _ => {
            let error = String::from_utf8_lossy(&out.stderr);
            Err(format!("git: {}", error.lines().last().unwrap_or("failed")))
        }
    }
}

/// The files in which two PRs clash. None when they fit, or when one of them does not even fit on the branch alone, which
/// is no news about the other.
pub fn try_both(dir: &Path, tip: &str, a: &Side, b: &Side) -> Result<Vec<String>, String> {
    let branch = tie(dir, tip, &[&a.fork, &b.fork])?;
    let first = tie(dir, &a.head, &[&a.fork])?;
    let second = tie(dir, &b.head, &[&b.fork])?;
    let Merge::Clean(with_first) = merge(dir, &branch, &first)? else {
        return Ok(Vec::new());
    };
    let Merge::Clash(files) = merge(dir, &tie(dir, &with_first, &[&branch, &first])?, &second)?
    else {
        return Ok(Vec::new());
    };
    Ok(match merge(dir, &branch, &second)? {
        Merge::Clean(_) => files,
        Merge::Clash(_) => Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, path::PathBuf, process::Command};

    fn run(dir: &Path, args: &[&str]) -> String {
        let who = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
        let out = Command::new("/usr/bin/git")
            .current_dir(dir)
            .args(who)
            .args(["-c", "commit.gpgsign=false"])
            .args(args)
            .output()
            .unwrap();
        assert!(out.status.success(), "{args:?}: {out:?}");
        String::from_utf8_lossy(&out.stdout).trim().into()
    }

    /// A branch from `main` as it is now, with this content in one file.
    fn branch(dir: &Path, name: &str, file: &str, text: &str) -> Side {
        let fork = run(dir, &["rev-parse", "main"]);
        run(dir, &["switch", "--quiet", "-c", name, "main"]);
        fs::write(dir.join(file), text).unwrap();
        run(dir, &["add", "-A"]);
        run(dir, &["commit", "--quiet", "-m", name]);
        let head = run(dir, &["rev-parse", "HEAD"]);
        run(dir, &["switch", "--quiet", "main"]);
        Side { head, fork }
    }

    fn made_up(name: &str) -> (PathBuf, PathBuf) {
        let root = std::env::temp_dir().join(format!("sift-trial-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let from = root.join("from");
        fs::create_dir_all(&from).unwrap();
        run(&from, &["init", "--quiet", "-b", "main"]);
        fs::write(from.join("a.ts"), "1\n2\n3\n4\n5\n6\n7\n").unwrap();
        fs::write(from.join("b.ts"), "x\n").unwrap();
        run(&from, &["add", "-A"]);
        run(&from, &["commit", "--quiet", "-m", "one"]);
        run(&from, &["config", "uploadpack.allowAnySHA1InWant", "true"]);
        run(&from, &["config", "uploadpack.allowFilter", "true"]);
        (root, from)
    }

    #[test]
    fn two_prs_clash_only_where_both_change_the_same_place() {
        let (root, from) = made_up("both");
        let two = branch(&from, "two", "a.ts", "1\ntwo\n3\n4\n5\n6\n7\n");
        // The branch moves between them, also in the file they share.
        fs::write(from.join("a.ts"), "1\n2\n3\n4\nfive\n6\n7\n").unwrap();
        run(&from, &["commit", "--quiet", "-am", "later"]);
        let too = branch(&from, "too", "a.ts", "1\n2!\n3\n4\nfive\n6\n7\n");
        let far = branch(&from, "far", "a.ts", "1\n2\n3\n4\nfive\n6\n7\n8\n");
        let bad = branch(&from, "bad", "b.ts", "y\n");
        fs::write(from.join("b.ts"), "z\n").unwrap();
        run(&from, &["commit", "--quiet", "-am", "last"]);
        let bad_too = branch(&from, "bad-too", "b.ts", "zz\n");
        let tip = run(&from, &["rev-parse", "main"]);

        let store = root.join("store.git");
        let sides = [&two, &too, &far, &bad, &bad_too];
        let mut oids: Vec<&str> = sides.iter().flat_map(|s| [&*s.head, &*s.fork]).collect();
        oids.push(&tip);
        code::fetch(&store, &format!("file://{}", from.display()), &oids).unwrap();
        can(&store).unwrap();
        let both = |a, b| try_both(&store, &tip, a, b).unwrap();
        assert_eq!(both(&two, &too), ["a.ts"]);
        assert_eq!(both(&too, &two), ["a.ts"], "either way round");
        assert!(both(&two, &far).is_empty());
        assert!(both(&far, &two).is_empty());
        for (a, b) in [(&bad, &bad_too), (&bad_too, &bad)] {
            assert!(both(a, b).is_empty(), "one does not fit on main by itself");
        }
        assert!(!store.join("a.ts").exists());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_trial_that_could_not_be_made_is_not_called_clean() {
        let (root, from) = made_up("gone");
        let tip = run(&from, &["rev-parse", "main"]);
        let good = branch(&from, "good", "a.ts", "1\n");
        let gone = Side {
            head: "a".repeat(40),
            fork: tip.clone(),
        };
        assert!(try_both(&from, &tip, &good, &gone).is_err());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn an_old_git_is_told_apart() {
        for (said, good) in [
            ("git version 2.39.5 (Apple Git-154)", true),
            ("git version 2.38.0", true),
            ("git version 3.0", true),
            ("git version 2.37.1 (Apple Git-137.1)", false),
            ("", false),
        ] {
            assert_eq!(new_enough(said), good, "{said}");
        }
    }
}
