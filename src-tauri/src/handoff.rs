//! Opens the AI you chose for this on one of your PRs, in your own checkout of the repository: in a Rex tab when Rex is
//! installed, otherwise in a Terminal window.

use crate::{
    about::about,
    ai::{self, Id},
    pr::PrRef,
    repos,
    store::Store,
};
use serde_json::Value;
use start::{SCRIPT, Start};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

mod start;

fn run(program: &Path, args: &[&str]) -> Result<String, String> {
    let out = Command::new(program)
        .args(args)
        .output()
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
    }
    let error = String::from_utf8_lossy(&out.stderr);
    Err(error.lines().next().unwrap_or("failed").to_string())
}

pub fn git(dir: &Path, args: &[&str]) -> Result<String, String> {
    let dir = dir.to_string_lossy();
    run(Path::new("/usr/bin/git"), &[&["-C", &*dir], args].concat())
}

/// `owner/repo` from any form of a GitHub address.
fn slug(url: &str) -> Option<(String, String)> {
    let path = url.trim().trim_end_matches('/').trim_end_matches(".git");
    let path = path
        .strip_prefix("git@github.com:")
        .or(path.strip_prefix("https://github.com/"))
        .or(path.strip_prefix("ssh://git@github.com/"))?;
    let (owner, repo) = path.split_once('/')?;
    (!repo.contains('/')).then(|| (owner.into(), repo.into()))
}

/// A checkout can still carry the name the repository had before it was renamed.
fn now_called(store: &Store, owner: &str, repo: &str) -> Option<String> {
    let key = format!("renamed:{owner}/{repo}");
    if let Some(known) = store.get(&key) {
        return Some(known);
    }
    let name = repos::repo_name(owner, repo).ok()?;
    let _ = store.put(&key, &name);
    Some(name)
}

/// The branch a folder is on, or the commit when it is on none.
pub fn branch(folder: &Path) -> String {
    let said = |args: &[&str]| git(folder, args).map(|s| s.trim().to_string());
    said(&["symbolic-ref", "--short", "-q", "HEAD"])
        .or_else(|_| said(&["rev-parse", "--short", "HEAD"]).map(|c| format!("commit {c}")))
        .unwrap_or_default()
}

/// Every checkout in your folder, each with the owner and the name that it says it has.
pub fn remotes(folder: &Path) -> Result<Vec<(PathBuf, String, String)>, String> {
    let dirs = fs::read_dir(folder).map_err(|e| format!("{}: {e}", folder.display()))?;
    let mut all: Vec<_> = dirs
        .flatten()
        .map(|d| d.path())
        // A worktree has a file here, and only the main checkout has a folder.
        .filter(|d| d.join(".git").is_dir())
        .filter_map(|d| {
            let (owner, repo) = slug(&git(&d, &["config", "remote.origin.url"]).ok()?)?;
            Some((d, owner, repo))
        })
        .collect();
    all.sort();
    Ok(all)
}

/// Your own checkout of the repository of a PR.
pub fn checkout(store: &Store, folder: &Path, pr: &PrRef) -> Result<PathBuf, String> {
    let mut all = remotes(folder)?;
    all.retain(|(_, owner, _)| owner.eq_ignore_ascii_case(&pr.owner));
    let same = |name: &str| name.eq_ignore_ascii_case(&pr.repo);
    if let Some((dir, ..)) = all.iter().find(|(.., name)| same(name)) {
        return Ok(dir.clone());
    }
    all.iter()
        .find(|(.., name)| now_called(store, &pr.owner, name).is_some_and(|n| same(&n)))
        .map(|(dir, ..)| dir.clone())
        .ok_or_else(|| format!("{} is not checked out in {}", pr.repo, folder.display()))
}

/// The folder that already has this branch, from `git worktree list --porcelain`.
pub fn has_branch(list: &str, branch: &str) -> Option<PathBuf> {
    let line = format!("branch refs/heads/{branch}");
    list.split("\n\n")
        .find(|w| w.lines().any(|l| l == line))
        .and_then(|w| w.lines().find_map(|l| l.strip_prefix("worktree ")))
        .map(PathBuf::from)
}

fn tab_called(tabs: &Value, label: &str) -> Option<String> {
    let all = tabs["windows"].as_array()?;
    let tab = all.iter().find(|w| w["label"].as_str() == Some(label))?;
    tab["window_id"].as_str().map(str::to_string)
}

fn rex() -> Option<PathBuf> {
    let home = std::env::var("HOME").ok()?;
    let inside = "Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex";
    let path = Path::new(&home).join(inside);
    path.exists().then_some(path)
}

/// One word of a shell command, whatever it holds.
pub fn quoted(word: &str) -> String {
    format!("'{}'", word.replace('\'', r"'\''"))
}

/// Terminal runs a file that ends in `.command`, which needs no permission to control other apps.
fn terminal(folder: &str, work: &[&str]) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let line: Vec<String> = work.iter().map(|w| quoted(w)).collect();
    let dir = std::env::temp_dir().join("sift-handoff");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join("Sift.command");
    let text = format!(
        "#!/bin/sh\ncd {} && exec {}\n",
        quoted(folder),
        line.join(" ")
    );
    fs::write(&file, text).map_err(|e| e.to_string())?;
    fs::set_permissions(&file, fs::Permissions::from_mode(0o700)).map_err(|e| e.to_string())?;
    let file = file.to_string_lossy();
    run(Path::new("/usr/bin/open"), &["-a", "Terminal", &file]).map(|_| ())
}

/// Says where it opened.
pub fn open(
    store: &Store,
    folder: &Path,
    pr: &PrRef,
    blockers: &[String],
    id: Id,
) -> Result<String, String> {
    let program = ai::services::program(id)?;
    // How each takes its first words: Claude Code also takes a name for the session.
    let how = match id {
        Id::Claude => "name",
        Id::Gemini => "-i",
        Id::Codex | Id::Grok => "",
    };
    let repo = checkout(store, folder, pr)?;
    let start = Start::of(&repo, pr, &about(store, pr))?;
    let label = repo.file_name().unwrap_or_default().to_string_lossy();
    let tab = format!("#{}", pr.number);
    let args = start.args(pr, blockers, &program, how);
    let repo = repo.to_string_lossy();
    let work: Vec<&str> = (["--", "/bin/sh", "-c", SCRIPT, "sift"].into_iter())
        .chain(args.iter().map(String::as_str))
        .collect();
    let Some(rex) = rex() else {
        terminal(&repo, &work[1..])?;
        return Ok("Terminal".into());
    };
    let sessions: Value =
        serde_json::from_str(&run(&rex, &["ls", "--json"])?).map_err(|e| e.to_string())?;
    let session = sessions["sessions"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|s| s["label"].as_str() == Some(&*label))
        .and_then(|s| s["session_id"].as_str());
    let open_tab = session.and_then(|id| {
        let tabs = run(&rex, &["window", "ls", "-s", id, "--json"]).ok()?;
        tab_called(&serde_json::from_str(&tabs).ok()?, &tab)
    });
    match (session, open_tab) {
        // It is still at work there. The tab closes when it ends.
        (Some(id), Some(tab)) => run(&rex, &["window", "focus", "-s", id, &tab])?,
        (Some(id), None) => run(
            &rex,
            &[&["window", "new", "-s", id, &tab, "-c", &repo][..], &work].concat(),
        )?,
        (None, _) => run(
            &rex,
            &[&["new", &*label, "--window", &tab, "-c", &repo][..], &work].concat(),
        )?,
    };
    let _ = Command::new("/usr/bin/open")
        .args(["-b", "com.superlogical.rex"])
        .status();
    Ok(format!("Rex, in the session “{label}”"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_every_form_of_an_address() {
        for url in [
            "git@github.com:acme/web.git\n",
            "https://github.com/acme/web",
            "https://github.com/acme/web.git",
            "ssh://git@github.com/acme/web.git",
        ] {
            assert_eq!(slug(url), Some(("acme".into(), "web".into())), "{url}");
        }
        assert_eq!(slug("https://example.com/acme/web"), None);
    }

    #[test]
    fn finds_the_folder_with_the_branch_and_not_a_similar_one() {
        let list = "worktree /a\nHEAD 1\nbranch refs/heads/main\n\nworktree /b c\nHEAD 2\nbranch refs/heads/feat/x-2\n\nworktree /d\nHEAD 3\ndetached\n";
        assert_eq!(has_branch(list, "feat/x-2"), Some("/b c".into()));
        assert_eq!(has_branch(list, "feat/x"), None);
    }

    #[test]
    fn nothing_escapes_from_a_quoted_word() {
        let odd = "it's $(date) `x` \"y\" ; rm\nnew";
        let out = Command::new("/bin/sh")
            .args(["-c", &format!("printf %s {}", quoted(odd))])
            .output()
            .unwrap();
        assert_eq!(String::from_utf8_lossy(&out.stdout), odd);
    }

    #[test]
    fn a_tab_is_found_by_its_whole_name() {
        let tabs = serde_json::json!({ "windows": [{ "window_id": "w1", "label": "#12" }, { "window_id": "w2", "label": "#1" }] });
        assert_eq!(tab_called(&tabs, "#1").as_deref(), Some("w2"));
        assert_eq!(tab_called(&tabs, "#2"), None);
    }
}
