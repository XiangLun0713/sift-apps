//! The full code of a PR in Sift's own folder, for the reads that need more than the diff.
//!
//! The code is someone else's, so nothing in it may take effect: links become plain files, and settings
//! that Claude Code would act on are never written to disk.

use crate::{
    github,
    handoff::quoted,
    pr::{self, PrRef},
};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::{Mutex, MutexGuard},
};

const LEFT_OUT: &str = "/*\n!.claude/\n!CLAUDE.md\n!CLAUDE.local.md\n!.mcp.json\n";
/// The same files, for a search. They are not even fetched, so looking for them would fail.
pub const NEVER_THERE: [&str; 4] = [
    ":(exclude,glob)**/.claude/**",
    ":(exclude,glob)**/CLAUDE.md",
    ":(exclude,glob)**/CLAUDE.local.md",
    ":(exclude,glob)**/.mcp.json",
];

/// Sift's own copy of a repository, without the files laid out.
pub fn store_of(root: &Path, owner: &str, repo: &str) -> PathBuf {
    root.join(format!("{owner}-{repo}.git"))
}

/// Two reviews can be drafted at once. Each has a folder that moves from PR to PR, because the first
/// checkout of a large repository takes most of a minute and a move takes seconds.
#[derive(Default)]
pub struct Trees {
    slots: [Mutex<()>; 2],
    fetching: Mutex<()>,
}

impl Trees {
    fn slot(&self) -> (usize, MutexGuard<'_, ()>) {
        for (i, slot) in self.slots.iter().enumerate() {
            if let Ok(free) = slot.try_lock() {
                return (i, free);
            }
        }
        (0, self.slots[0].lock().unwrap_or_else(|e| e.into_inner()))
    }

    /// Fetches commits without their history, and gives the folder of Sift's own copy that has them.
    pub fn bring(&self, root: &Path, pr: &PrRef, oids: &[&str]) -> Result<PathBuf, String> {
        let (owner, repo) = (&pr.owner, &pr.repo);
        if !pr::is_name(owner) || !pr::is_name(repo) || !oids.iter().all(|o| github::is_commit(o)) {
            return Err("This is not code of a PR".into());
        }
        let store = store_of(root, owner, repo);
        let _one = self.fetching.lock().unwrap_or_else(|e| e.into_inner());
        fetch(
            &store,
            &format!("https://github.com/{owner}/{repo}.git"),
            oids,
        )?;
        Ok(store)
    }

    /// Runs `work` in a folder that holds the PR's code at its newest commit.
    pub fn with<T>(
        &self,
        root: &Path,
        pr: &Value,
        work: impl FnOnce(&Path) -> Result<T, String>,
    ) -> Result<T, String> {
        let part = |v: &Value| v.as_str().unwrap_or_default().to_string();
        let (owner, repo, oid) = (
            part(&pr["repository"]["owner"]["login"]),
            part(&pr["repository"]["name"]),
            part(&pr["headRefOid"]),
        );
        if !pr::is_name(&owner) || !pr::is_name(&repo) || !github::is_commit(&oid) {
            return Err("This PR has no code to read".into());
        }
        let (slot, _held) = self.slot();
        let store = store_of(root, &owner, &repo);
        let tree = root.join(format!("{owner}-{repo}-{slot}"));
        {
            let _one = self.fetching.lock().unwrap_or_else(|e| e.into_inner());
            fetch(
                &store,
                &format!("https://github.com/{owner}/{repo}.git"),
                &[&oid],
            )?;
        }
        if tree.exists() && show(&tree, &oid).is_ok() {
            return work(&tree);
        }
        // Missing, or left half written by a quit. It only holds a copy, so it is made again.
        let _ = fs::remove_dir_all(&tree);
        git(&store, &["worktree", "prune"])?;
        let path = tree.to_string_lossy();
        git(
            &store,
            &[
                "worktree",
                "add",
                "--quiet",
                "--detach",
                "--no-checkout",
                &path,
                &oid,
            ],
        )?;
        show(&tree, &oid)?;
        work(&tree)
    }
}

/// Git with your login, where nothing in the repository can take effect.
pub fn command(dir: &Path) -> Command {
    // Git asks for the login only when GitHub wants one, so work on a copy that is already here goes on without `gh`.
    let gh = github::program().unwrap_or_else(|_| "gh".into());
    let login = format!(
        "credential.helper=!{} auth git-credential",
        quoted(&gh.to_string_lossy())
    );
    let mut git = Command::new("/usr/bin/git");
    git.current_dir(dir)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_LFS_SKIP_SMUDGE", "1")
        .args(["-c", "credential.helper=", "-c", &login])
        .args([
            "-c",
            "core.hooksPath=/dev/null",
            "-c",
            "core.symlinks=false",
        ])
        .args([
            "-c",
            "core.sparseCheckout=true",
            "-c",
            "core.sparseCheckoutCone=false",
        ]);
    git
}

pub fn git(dir: &Path, args: &[&str]) -> Result<String, String> {
    let out = command(dir)
        .args(args)
        .output()
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).trim().to_string());
    }
    let error = String::from_utf8_lossy(&out.stderr);
    Err(format!("git: {}", error.lines().last().unwrap_or("failed")))
}

pub fn fetch(store: &Path, url: &str, oids: &[&str]) -> Result<(), String> {
    if !store.join("HEAD").exists() {
        fs::create_dir_all(store).map_err(|e| e.to_string())?;
        git(store, &["init", "--quiet", "--bare"])?;
    }
    for (key, value) in [
        ("remote.origin.url", url),
        ("remote.origin.promisor", "true"),
        ("remote.origin.partialclonefilter", "blob:none"),
    ] {
        git(store, &["config", key, value])?;
    }
    let args = [
        "fetch",
        "--quiet",
        "--depth",
        "1",
        "--filter=blob:none",
        "--no-tags",
        "origin",
    ];
    git(store, &[&args[..], oids].concat()).map(|_| ())
}

/// Moves the folder to a commit. Only files that differ are written.
fn show(tree: &Path, oid: &str) -> Result<(), String> {
    let own = PathBuf::from(git(tree, &["rev-parse", "--absolute-git-dir"])?);
    let _ = fs::remove_file(own.join("index.lock"));
    fs::create_dir_all(own.join("info")).map_err(|e| e.to_string())?;
    fs::write(own.join("info/sparse-checkout"), LEFT_OUT).map_err(|e| e.to_string())?;
    git(tree, &["read-tree", "-mu", oid]).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_in_the_code_can_take_effect() {
        let root = std::env::temp_dir().join(format!("sift-code-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let from = root.join("from");
        fs::create_dir_all(from.join("src/.claude")).unwrap();
        fs::create_dir_all(from.join(".claude")).unwrap();
        for f in [
            "a.ts",
            "CLAUDE.md",
            "src/CLAUDE.md",
            ".mcp.json",
            ".claude/settings.json",
            "src/.claude/x",
        ] {
            fs::write(from.join(f), "x").unwrap();
        }
        std::os::unix::fs::symlink("/etc/hosts", from.join("link")).unwrap();
        git(&from, &["init", "--quiet"]).unwrap();
        let all = [
            "-c",
            "core.symlinks=true",
            "-c",
            "core.sparseCheckout=false",
            "add",
            "-A",
        ];
        git(&from, &all).unwrap();
        let who = [
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@example.com",
            "-c",
            "commit.gpgsign=false",
        ];
        git(
            &from,
            &[&who[..], &["commit", "--quiet", "-m", "x"]].concat(),
        )
        .unwrap();
        let oid = git(&from, &["rev-parse", "HEAD"]).unwrap();
        git(&from, &["config", "uploadpack.allowAnySHA1InWant", "true"]).unwrap();
        git(&from, &["config", "uploadpack.allowFilter", "true"]).unwrap();

        let store = root.join("store.git");
        fetch(&store, &format!("file://{}", from.display()), &[&oid]).unwrap();
        let tree = root.join("tree");
        let path = tree.to_string_lossy().into_owned();
        git(
            &store,
            &[
                "worktree",
                "add",
                "--quiet",
                "--detach",
                "--no-checkout",
                &path,
                &oid,
            ],
        )
        .unwrap();
        show(&tree, &oid).unwrap();

        assert!(tree.join("a.ts").exists());
        assert!(fs::symlink_metadata(tree.join("link")).unwrap().is_file());
        for gone in [
            "CLAUDE.md",
            "src/CLAUDE.md",
            ".mcp.json",
            ".claude",
            "src/.claude",
        ] {
            assert!(!tree.join(gone).exists(), "{gone}");
        }
        show(&tree, &oid).unwrap();
        // The files that were left out are not here at all, and a search does without them.
        let found = crate::uses::find(&store, None, &oid, "main", "x").unwrap();
        let found = serde_json::to_value(found).unwrap();
        assert_eq!(found["uses"].as_array().unwrap().len(), 1);
        assert_eq!(found["uses"][0]["path"], "a.ts");
        fs::remove_dir_all(&root).unwrap();
    }
}
