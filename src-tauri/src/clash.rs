//! Which two open PRs will clash once one of them is merged. Tried on this Mac, never on GitHub.

use crate::{
    app::{code_folder, config, log},
    code::Trees,
    feature, github,
    pr::PrRef,
    stacks::named,
    store::Store,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, HashSet},
    path::Path,
    sync::Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State};
use trial::Side;

mod trial;

feature![clashes];

const KEY: &str = "clashes";
/// New pairs at each check with GitHub. The rest follow at the next one.
const AT_ONCE: usize = 20;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Clash {
    a: PrRef,
    b: PrRef,
    files: Vec<String>,
}

/// The pairs in your lists that clash, as last tried.
#[tauri::command(async)]
fn clashes(app: AppHandle, store: State<'_, Store>) -> Result<Vec<Clash>, String> {
    let config = config(&app)?;
    let mut all = known(&store);
    all.retain(|c| [&c.a, &c.b].iter().all(|p| config.has(&p.owner, &p.repo)));
    Ok(all)
}

fn known(store: &Store) -> Vec<Clash> {
    let kept = store.get(KEY);
    kept.and_then(|k| serde_json::from_str(&k).ok())
        .unwrap_or_default()
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

/// What a PR changes. Without all of it nothing can be ruled out.
#[derive(Debug, Default)]
struct Touched {
    paths: HashSet<String>,
    folders: HashSet<String>,
    /// Sift does not know what a renamed file was called before.
    renames: bool,
}

fn touched(files: &str) -> Option<Touched> {
    let files: Vec<Value> = serde_json::from_str(files).ok()?;
    let mut all = Touched::default();
    for f in &files {
        let path = s(&f["path"]);
        all.renames |= f["status"] == "renamed";
        all.paths.insert(path.into());
        let folders = path.match_indices('/').map(|(i, _)| path[..i].to_string());
        all.folders.extend(folders);
    }
    Some(all)
}

/// Two PRs can clash only in a file both change, or where one makes a folder of the other's file.
fn may_clash(a: &Touched, b: &Touched) -> bool {
    a.renames
        || b.renames
        || !a.paths.is_disjoint(&b.paths)
        || !a.paths.is_disjoint(&b.folders)
        || !b.paths.is_disjoint(&a.folders)
}

struct Open<'a> {
    pr: PrRef,
    raw: &'a Value,
    touched: Touched,
}

impl Open<'_> {
    fn branch(&self) -> (&str, &str, &str) {
        (&self.pr.owner, &self.pr.repo, s(&self.raw["baseRefName"]))
    }
    fn head(&self) -> &str {
        s(&self.raw["headRefOid"])
    }
}

/// One that conflicts with its branch already has to change first.
fn open<'a>(store: &Store, queue: &'a Value) -> Vec<Open<'a>> {
    let mut seen = HashSet::new();
    let lists = ["asked", "mine", "agents"].iter();
    lists
        .filter_map(|k| queue[*k].as_array())
        .flatten()
        .filter(|raw| raw["mergeable"] != "CONFLICTING" && github::is_commit(s(&raw["headRefOid"])))
        .filter_map(|raw| {
            let pr = named(raw).filter(|pr| seen.insert(pr.to_string()))?;
            let touched = touched(&github::known_files(store, raw)?)?;
            Some(Open { pr, raw, touched })
        })
        .collect()
}

type Pair<'a> = (&'a Open<'a>, &'a Open<'a>);
/// Only PRs into the same branch. The layers of a stack go into each other, and are tied anyway.
fn pairs<'a>(all: &'a [Open<'a>]) -> Vec<Pair<'a>> {
    let rest = |i: usize| all[i + 1..].iter();
    (all.iter().enumerate())
        .flat_map(|(i, a)| rest(i).map(move |b| (a, b)))
        .filter(|(a, b)| a.branch() == b.branch() && may_clash(&a.touched, &b.touched))
        .collect()
}

/// A result stays right for as long as neither PR changes.
fn pair_key((a, b): Pair) -> String {
    let mut two = [a, b].map(|p| format!("{}@{}", p.pr, p.head()));
    two.sort();
    format!("clash:{}", two.join("+"))
}

/// How often a pair was tried without a result.
fn failures(store: &Store, pair: Pair) -> u32 {
    let kept = store.get(&format!("failed:{}", pair_key(pair)));
    kept.and_then(|n| n.parse().ok()).unwrap_or(0)
}

/// Where a PR left its branch.
fn fork(store: &Store, p: &Open) -> Result<String, String> {
    let key = format!("fork:{}@{}", p.pr, p.head());
    if let Some(known) = store.get(&key) {
        return Ok(known);
    }
    let (owner, repo, base) = p.branch();
    let url = format!(
        "repos/{owner}/{repo}/compare/{}...{}?per_page=1",
        github::encode(base),
        p.head()
    );
    let oid = github::gh(&["api", &url, "--jq", ".merge_base_commit.sha"])?;
    let oid = oid.trim();
    if !github::is_commit(oid) {
        return Err("GitHub did not say where this PR started".into());
    }
    store.put(&key, oid)?;
    Ok(oid.into())
}

fn tip((owner, repo, base): (&str, &str, &str)) -> Result<String, String> {
    let url = format!("repos/{owner}/{repo}/commits/{}", github::encode(base));
    let oid = github::gh(&["api", &url, "--jq", ".sha"])?;
    Ok(oid.trim().into())
}

/// Tries the new pairs of one branch, after fetching everything they need at once.
fn try_new(store: &Store, trees: &Trees, root: &Path, new: &[Pair]) -> Result<(), String> {
    let Some((one, _)) = new.first() else {
        return Ok(());
    };
    let (mut sides, mut problem) = (BTreeMap::new(), None);
    for p in new.iter().flat_map(|(a, b)| [a, b]) {
        if !sides.contains_key(p.head()) {
            match fork(store, p) {
                Ok(fork) => {
                    let head = p.head().to_string();
                    sides.insert(p.head(), Side { head, fork });
                }
                // The others can still be tried.
                Err(e) => problem = Some(format!("{}: {e}", p.pr)),
            }
        }
    }
    // Asked for last, because it must not be older than the places where they started.
    let tip = tip(one.branch())?;
    let mut oids: Vec<&str> = sides.values().flat_map(|s| [&*s.head, &*s.fork]).collect();
    oids.push(&tip);
    oids.sort();
    oids.dedup();
    let dir = trees.bring(root, &one.pr, &oids)?;
    let tried = try_each(store, new, |pair| {
        let (a, b) = (sides.get(pair.0.head())?, sides.get(pair.1.head())?);
        Some(trial::try_both(&dir, &tip, a, b))
    });
    problem.map_or(tried, Err)
}

/// Keeps the result of each pair. One that fails does not hold up the others, and is told at the end.
fn try_each(
    store: &Store,
    new: &[Pair],
    trial: impl Fn(&Pair) -> Option<Result<Vec<String>, String>>,
) -> Result<(), String> {
    let mut problem = None;
    for pair in new {
        match trial(pair) {
            Some(Ok(files)) => store.put(&pair_key(*pair), &json!(files).to_string())?,
            Some(Err(e)) => problem = Some(format!("{} and {}: {e}", pair.0.pr, pair.1.pr)),
            None => {}
        }
    }
    problem.map_or(Ok(()), Err)
}

/// What is known of these pairs now.
fn found(store: &Store, pairs: &[Pair]) -> Vec<Clash> {
    let files = |pair: Pair| -> Option<Vec<String>> {
        serde_json::from_str(&store.get(&pair_key(pair))?).ok()
    };
    (pairs.iter())
        .filter_map(|pair| {
            let files = files(*pair).filter(|f| !f.is_empty())?;
            Some(Clash {
                a: pair.0.pr.clone(),
                b: pair.1.pr.clone(),
                files,
            })
        })
        .collect()
}

fn round(
    store: &Store,
    queue: &Value,
    try_new: impl Fn(&[Pair]) -> Result<(), String>,
) -> Result<usize, String> {
    let open = open(store, queue);
    let pairs = pairs(&open);
    let mut new: Vec<Pair> = pairs.clone();
    new.retain(|p| store.get(&pair_key(*p)).is_none());
    // Otherwise the same failing pairs would come first at every check, and the rest never.
    new.sort_by_cached_key(|p| failures(store, *p));
    new.truncate(AT_ONCE);
    let mut by_branch: BTreeMap<_, Vec<Pair>> = BTreeMap::new();
    for p in &new {
        by_branch.entry(p.0.branch()).or_default().push(*p);
    }
    // One repository that cannot be reached must not hide what is known of the others.
    let tried: Vec<_> = by_branch.values().map(|all| try_new(all)).collect();
    for p in new.iter().filter(|p| store.get(&pair_key(**p)).is_none()) {
        let times = failures(store, *p) + 1;
        store.put(&format!("failed:{}", pair_key(*p)), &times.to_string())?;
    }
    store.put(KEY, &json!(found(store, &pairs)).to_string())?;
    tried.into_iter().collect::<Result<Vec<_>, _>>()?;
    Ok(new.len())
}

/// Looks at the lists after each check with GitHub.
pub fn follow(app: &AppHandle, queue: &Value) {
    static ONE: Mutex<()> = Mutex::new(());
    let Ok(_one) = ONE.try_lock() else { return };
    let (store, trees) = (app.state::<Store>(), app.state::<Trees>());
    let before = known(&store);
    let done = code_folder(app).and_then(|root| {
        round(&store, queue, |new| {
            trial::can(&std::env::temp_dir())?;
            try_new(&store, &trees, &root, new)
        })
    });
    match done {
        Ok(0) => {}
        done => log(app, &format!("tried pairs of PRs: {done:?}")),
    }
    if known(&store) != before {
        let _ = app.emit("changed", ());
    }
}

#[cfg(test)]
mod tests;
