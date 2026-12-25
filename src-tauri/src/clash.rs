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
    all.retain(|c| config.has(&c.a.owner));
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
    for pair in new {
        let (Some(a), Some(b)) = (sides.get(pair.0.head()), sides.get(pair.1.head())) else {
            continue;
        };
        let files = trial::try_both(&dir, &tip, a, b)?;
        store.put(&pair_key(*pair), &json!(files).to_string())?;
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
    new.truncate(AT_ONCE);
    let mut by_branch: BTreeMap<_, Vec<Pair>> = BTreeMap::new();
    for p in &new {
        by_branch.entry(p.0.branch()).or_default().push(*p);
    }
    // One repository that cannot be reached must not hide what is known of the others.
    let tried: Vec<_> = by_branch.values().map(|all| try_new(all)).collect();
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
mod tests {
    use super::*;
    use std::cell::RefCell;

    /// One PR into a branch, with the files it changes.
    fn pr(store: &Store, number: u64, base: &str, files: &[(&str, &str)]) -> Value {
        let oid = format!("{number:040x}");
        let files: Vec<Value> = (files.iter())
            .map(|(path, status)| json!({ "path": path, "status": status }))
            .collect();
        let name = format!("files:acme/web#{number}@{oid}");
        store.put(&name, &json!(files).to_string()).unwrap();
        json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": number,
            "baseRefName": base, "headRefOid": oid, "mergeable": "MERGEABLE" })
    }
    fn numbers(pair: &Pair) -> (u64, u64) {
        (pair.0.pr.number, pair.1.pr.number)
    }

    #[test]
    fn only_prs_that_can_clash_are_tried() {
        let store = Store::memory();
        let m = "modified";
        let mut stuck = pr(&store, 6, "main", &[("a.ts", m)]);
        stuck["mergeable"] = "CONFLICTING".into();
        let one = pr(&store, 1, "main", &[("a.ts", m), ("src/x.ts", m)]);
        let queue = json!({ "mine": [one.clone(), stuck], "asked": [
            one,
            pr(&store, 2, "main", &[("a.ts", m)]),
            pr(&store, 3, "main", &[("b.ts", m)]),
            pr(&store, 4, "dates", &[("a.ts", m)]),
            pr(&store, 5, "main", &[("src", "added")]),
        ] });
        let open = open(&store, &queue);
        let all: Vec<_> = pairs(&open).iter().map(numbers).collect();
        assert_eq!(all, [(1, 2), (1, 5)]);
    }

    #[test]
    fn a_renamed_file_rules_nothing_out() {
        let of = |path: &str, status: &str| {
            touched(&json!([{ "path": path, "status": status }]).to_string()).unwrap()
        };
        assert!(may_clash(
            &of("new.ts", "renamed"),
            &of("old.ts", "modified")
        ));
        assert!(!may_clash(
            &of("new.ts", "added"),
            &of("old.ts", "modified")
        ));
    }

    #[test]
    fn a_pair_is_tried_once_until_one_of_them_changes() {
        let store = Store::memory();
        let files = [("a.ts", "modified")];
        let (one, two) = (pr(&store, 1, "main", &files), pr(&store, 2, "main", &files));
        let tried = RefCell::new(Vec::new());
        let go = |queue: Value| {
            round(&store, &queue, |new| {
                for p in new {
                    tried.borrow_mut().push(numbers(p));
                    store.put(&pair_key(*p), r#"["a.ts"]"#)?;
                }
                Ok(())
            })
        };
        assert_eq!(go(json!({ "asked": [one, two] })), Ok(1));
        assert_eq!(go(json!({ "asked": [two, one] })), Ok(0));
        assert_eq!(known(&store)[0].files, ["a.ts"]);
        let oid = "b".repeat(40);
        let mut pushed = one.clone();
        pushed["headRefOid"] = (&*oid).into();
        let name = format!("files:acme/web#1@{oid}");
        store
            .put(&name, r#"[{"path":"a.ts","status":"modified"}]"#)
            .unwrap();
        assert_eq!(go(json!({ "asked": [pushed, two] })), Ok(1));
        assert_eq!(tried.borrow().len(), 2);
        assert_eq!(go(json!({ "asked": [two] })), Ok(0));
        assert!(known(&store).is_empty(), "one of them is closed");
    }

    #[test]
    fn a_failed_trial_is_no_result() {
        let store = Store::memory();
        let files = [("a.ts", "modified")];
        let queue =
            json!({ "asked": [pr(&store, 1, "main", &files), pr(&store, 2, "main", &files)] });
        let failed = round(&store, &queue, |_| Err("offline".into()));
        assert_eq!(failed, Err("offline".into()));
        assert!(known(&store).is_empty());
        assert_eq!(
            round(&store, &queue, |new| {
                assert_eq!(new.len(), 1);
                Ok(())
            }),
            Ok(1)
        );
    }
}
