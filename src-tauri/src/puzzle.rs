//! Puzzles from old fixes: the code as it was before one, and the lines that the fix replaced. Everything comes from the
//! checkouts on this Mac of repositories you allow. Nothing is fetched, written or asked of GitHub.

use crate::{
    app::{checkouts, config},
    feature,
    handoff::remotes,
    scars::is_a_fix,
};
use serde::Serialize;
use std::{
    io::Write,
    path::Path,
    process::{Command, Stdio},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::AppHandle;

mod patch;
#[cfg(test)]
mod tests;

feature![puzzles];

/// How many lines a puzzle shows, and how few make one.
const SHOWN: usize = 24;
const LEAST: usize = 8;
/// A longer line was not written by hand, or does not fit.
const LONGEST: usize = 180;
/// Older ones say little about the code of today.
const COMMITS: &str = "--max-count=6000";
const FIXES: usize = 400;
const REPOS: usize = 30;
/// One in so many has nothing wrong, so that looking for a fault is a question too.
const QUIET_IN: usize = 5;
const STOOD: u64 = 90 * 24 * 3600;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Puzzle {
    /// The start of a commit. It says nothing to a person, and the interface keeps it to not ask twice.
    id: String,
    repo: String,
    file: String,
    start: usize,
    lines: Vec<String>,
    /// The numbers of the lines that the fix replaced. Empty when nothing is wrong.
    wrong: Vec<usize>,
    now: Vec<String>,
    /// What the fix said it did, without names or numbers.
    why: String,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Looked {
    repo: String,
    fixes: usize,
    puzzles: usize,
}

#[derive(Debug, Default, Serialize)]
pub struct Found {
    /// You chose a folder with your checkouts.
    folder: bool,
    looked: Vec<Looked>,
    puzzles: Vec<Puzzle>,
}

/// Every puzzle in your own copies of the repositories you allow, and how many old fixes were looked at.
#[tauri::command(async)]
fn puzzles(app: AppHandle) -> Result<Found, String> {
    let config = config(&app)?;
    let Some(folder) = checkouts(&app)? else {
        return Ok(Found::default());
    };
    let now = SystemTime::now().duration_since(UNIX_EPOCH);
    let now = now.map_or(0, |d| d.as_secs());
    find(&folder, |owner, name| config.has(owner, name), now)
}

fn find(folder: &Path, has: impl Fn(&str, &str) -> bool, now: u64) -> Result<Found, String> {
    let mut found = Found {
        folder: true,
        ..Found::default()
    };
    let mut names: Vec<String> = Vec::new();
    let all = remotes(folder)?;
    let ours = all.iter().filter(|(_, owner, name)| has(owner, name));
    for (dir, owner, name) in ours {
        let repo = format!("{owner}/{name}");
        // Two checkouts of one repository have the same old fixes.
        if names.len() == REPOS || names.contains(&repo) {
            continue;
        }
        let (fixes, puzzles) = in_repo(dir, &repo, now);
        found.looked.push(Looked {
            repo: repo.clone(),
            fixes,
            puzzles: puzzles.len(),
        });
        found.puzzles.extend(puzzles);
        names.push(repo);
    }
    // A commit is a random number, so this mixes them, and in the same way each time.
    found.puzzles.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(found)
}

/// Git as it is without the settings of the repository that run a program, and without a way out.
fn git(dir: &Path, args: &[&str]) -> Command {
    let mut git = Command::new("/usr/bin/git");
    git.current_dir(dir)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_OPTIONAL_LOCKS", "0")
        // Git would fetch what a partial copy misses, one file at a time.
        .args(["-c", "protocol.allow=never", "-c", "core.quotePath=false"])
        .args(["-c", "core.fsmonitor=false"])
        .args(args)
        .stdin(Stdio::null())
        .stderr(Stdio::null());
    git
}

fn say(dir: &Path, args: &[&str]) -> Option<String> {
    let out = git(dir, args).output().ok()?;
    let said = String::from_utf8_lossy(&out.stdout).into_owned();
    out.status.success().then_some(said)
}

/// What the commits changed, each after a line with its number. A copy that misses some gives those before it.
fn changes(dir: &Path, commits: &[&str]) -> String {
    let args = [
        "diff-tree",
        "--stdin",
        "-r",
        "-p",
        "-w",
        "--unified=0",
        "--no-renames",
        "--no-color",
        "--no-ext-diff",
        "--no-textconv",
        "--src-prefix=a/",
        "--dst-prefix=b/",
    ];
    let child = git(dir, &args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn();
    let Ok(mut child) = child else {
        return String::new();
    };
    let list = commits.join("\n") + "\n";
    let to = child.stdin.take();
    // From a thread of its own, because git answers before it has heard all of a long list.
    let told = std::thread::spawn(move || to.map(|mut to| to.write_all(list.as_bytes())));
    let out = child.wait_with_output();
    let _ = told.join();
    out.map(|o| String::from_utf8_lossy(&o.stdout).into_owned())
        .unwrap_or_default()
}

/// How many fixes there were to look at, and the puzzles they gave.
fn in_repo(dir: &Path, repo: &str, now: u64) -> (usize, Vec<Puzzle>) {
    let tip = ["HEAD", "main", "master"].iter().find_map(|b| {
        let name = format!("refs/remotes/origin/{b}^{{commit}}");
        say(dir, &["rev-parse", "--verify", "--quiet", &name])
    });
    let Some(tip) = tip.map(|t| t.trim().to_string()) else {
        return (0, Vec::new());
    };
    let log = [
        "log",
        "--no-show-signature",
        "--no-merges",
        COMMITS,
        "--format=%H %s",
        &tip,
    ];
    let log = say(dir, &log).unwrap_or_default();
    let fixes: Vec<(&str, &str)> = log
        .lines()
        .filter_map(|l| l.split_once(' '))
        .filter(|(_, title)| is_a_fix(title))
        .take(FIXES)
        .collect();
    let ids: Vec<&str> = fixes.iter().map(|(id, _)| *id).collect();
    let text = changes(dir, &ids);
    let mut all: Vec<Puzzle> = patch::commits(&text)
        .into_iter()
        .filter_map(|(id, files)| {
            let title = fixes.iter().find(|(f, _)| *f == id)?.1;
            let (path, change) = patch::clear(&files)?;
            let before = say(dir, &["cat-file", "blob", &format!("{id}^:{path}")])?;
            puzzle(repo, id, path, &before, &change, title)
        })
        .collect();
    let quiet: Vec<Puzzle> = all
        .iter()
        .step_by(QUIET_IN - 1)
        .filter_map(|p| quiet(dir, repo, &tip, p, now))
        .collect();
    all.extend(quiet);
    (fixes.len(), all)
}

/// A number that a commit always gives, so that a puzzle looks the same each time.
fn dice(id: &str, sides: usize) -> usize {
    let n = usize::from_str_radix(id.get(..7).unwrap_or_default(), 16).unwrap_or(0);
    n % sides.max(1)
}

/// The first line to show, so that the fault is not always in the middle.
fn begin(id: &str, first: usize, last: usize, all: usize) -> usize {
    let room = SHOWN.saturating_sub(last - first + 1);
    let from = first.saturating_sub(dice(id, room + 1));
    from.min((all + 1).saturating_sub(SHOWN)).max(1)
}

fn window(text: &str, start: usize) -> Option<Vec<String>> {
    let lines: Vec<String> = text
        .lines()
        .skip(start - 1)
        .take(SHOWN)
        .map(|l| l.trim_end().to_string())
        .collect();
    let fits = lines.len() >= LEAST && lines.iter().all(|l| l.chars().count() <= LONGEST);
    fits.then_some(lines)
}

fn puzzle(
    repo: &str,
    id: &str,
    path: &str,
    before: &str,
    change: &patch::Change,
    title: &str,
) -> Option<Puzzle> {
    let (first, last) = (*change.gone.first()?, *change.gone.last()?);
    let start = begin(id, first, last, before.lines().count());
    Some(Puzzle {
        id: id.get(..12)?.into(),
        repo: repo.into(),
        file: path.into(),
        start,
        lines: window(before, start)?,
        wrong: change.gone.clone(),
        now: change.came.clone(),
        why: words_of(title),
    })
}

/// What a fix says of itself, without its kind, its number and anyone's name.
fn words_of(title: &str) -> String {
    let kind = title.split_once(": ").filter(|(k, _)| !k.contains(' '));
    let said = kind.map_or(title, |(_, rest)| rest);
    let kept: Vec<&str> = said
        .split_whitespace()
        .filter(|w| {
            let w = w.trim_matches(|c| "()[],.".contains(c));
            let number = |n: &str| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit());
            !w.starts_with('@') && !w.strip_prefix('#').is_some_and(number)
        })
        .collect();
    kept.join(" ")
}

/// Lines of the same file as they are today, when none of them changed for a long time.
fn quiet(dir: &Path, repo: &str, tip: &str, like: &Puzzle, now: u64) -> Option<Puzzle> {
    let text = say(dir, &["cat-file", "blob", &format!("{tip}:{}", like.file)])?;
    let all = text.lines().count();
    let start = 1 + dice(&like.id, (all + 1).saturating_sub(SHOWN));
    let lines = window(&text, start)?;
    let range = format!("{start},+{}", lines.len());
    let blame = [
        "blame",
        "--no-textconv",
        "--line-porcelain",
        "-w",
        "-L",
        &range,
        tip,
        "--",
        &like.file,
    ];
    let blame = say(dir, &blame)?;
    // Where a short copy ends, git gives every older line to its last commit.
    if blame.lines().any(|l| l == "boundary") {
        return None;
    }
    let mut times = blame.lines().filter_map(|l| {
        let at = l.strip_prefix("committer-time ")?;
        at.parse::<u64>().ok()
    });
    let stood = times.all(|at| at + STOOD < now);
    let telling = lines.iter().filter(|l| patch::tells(l)).count() >= LEAST;
    (stood && telling).then(|| Puzzle {
        id: format!("{}q", like.id),
        repo: repo.into(),
        file: like.file.clone(),
        start,
        lines,
        wrong: Vec::new(),
        now: Vec::new(),
        why: String::new(),
    })
}
