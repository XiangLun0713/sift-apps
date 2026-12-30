use super::*;
use serde_json::json;

/// A Mac on which `kim` reviews for `globex`.
fn store() -> Store {
    let store = Store::memory();
    let pr = json!({
        "number": 7, "title": "NOVA-812 Move refunds to the ledger",
        "repository": { "name": "payments-core", "owner": { "login": "globex" } },
        "author": { "login": "robin" }, "headRefName": "feat/refund-ledger", "baseRefName": "main",
        "reviewThreads": { "nodes": [{ "path": "src/refunds/ledger.ts", "comments": { "nodes": [{ "author": { "login": "lee-w" } }] } }] },
    });
    let queue = json!({ "me": "kim", "asked": [pr], "mine": [], "agents": [] });
    store.put("queue", &queue.to_string()).unwrap();
    let files = json!([{ "path": "src/index.ts" }, { "path": "db/vault_rotation.sql" }, { "path": "README.md" }]);
    store
        .put("files:globex/web#3@abc", &files.to_string())
        .unwrap();
    store
}

fn names(config: &Config) -> Names {
    Names::of(&store(), config).unwrap()
}
fn found(line: &str) -> Vec<String> {
    let all = names(&Config::default()).found(line);
    all.into_iter().map(|(name, _)| name).collect()
}

#[test]
fn each_kind_of_name_from_your_prs_is_found() {
    for (line, name) in [
        ("made for Globex", "globex"),
        ("const theme = 'globexTheme'", "globex"),
        ("f.path.startsWith('payments-core')", "payments-core"),
        ("as in feat/refund-ledger", "feat/refund-ledger"),
        ("// move refunds to the ledger", ""),
        ("see NOVA-812 Move refunds to the ledger", "nova-812"),
        ("see nova-812", "nova-812"),
        ("Robin asked for it", "robin"),
        ("thanks to @lee-w", "lee-w"),
        ("path === 'src/refunds/ledger.ts'", "src/refunds/ledger.ts"),
        ("endsWith('refunds/ledger.ts')", "refunds/ledger.ts"),
        ("ledger.ts", "ledger.ts"),
        ("vault_rotation.sql", "vault_rotation.sql"),
    ] {
        let all = found(line);
        match name {
            "" => assert!(all.is_empty(), "{line}: {all:?}"),
            _ => assert!(all.iter().any(|n| n == name), "{line}: {all:?}"),
        }
    }
}

#[test]
fn an_owner_is_found_however_its_name_is_written() {
    let written = |owner: &str, line: &str| {
        let config = Config {
            repos: Some(vec![format!("{owner}/x")]),
            ..Config::default()
        };
        names(&config).found(line).len()
    };
    for owner in ["initechsoft", "initech-soft"] {
        for line in [
            "made for Initech Soft",
            "Initech-Soft",
            "initech_soft.com",
            "getInitechSoftRate()",
            "InitechSoft",
        ] {
            assert_eq!(written(owner, line), 1, "{owner}: {line}");
        }
    }
    // Words that stand everywhere are no name, also when two of them make an owner.
    assert_eq!(written("web-tools", "all the web tools"), 0);
}

#[test]
fn what_stands_in_every_repository_is_no_finding() {
    for line in [
        "src/index.ts, README.md, main and web",
        "(pr) => pr.files.map((f) => f.path)",
        "kim",
        "robinson and the ledger",
    ] {
        assert_eq!(found(line), Vec::<String>::new(), "{line}");
    }
}

#[test]
fn names_in_your_settings_count_too() {
    let config = Config {
        repos: Some(vec!["acme/warehouse".into()]),
        service: "review-owl[bot]".into(),
        code: "~/clients/north".into(),
        ..Config::default()
    };
    let names = names(&config);
    for line in [
        "acme",
        "the warehouse",
        "by review-owl",
        "in ~/clients/north",
    ] {
        assert_eq!(names.found(line).len(), 1, "{line}");
    }
}

#[test]
fn work_that_outlives_its_pr_still_counts() {
    let store = Store::memory();
    store.save_draft("initech/tps#4", Some("{}")).unwrap();
    let names = Names::of(&store, &Config::default()).unwrap();
    assert_eq!(names.found("initech").len(), 1);
}

#[test]
fn the_public_repository_of_sift_is_no_secret() {
    let store = Store::memory();
    let (owner, repo) = SIFT;
    let files = json!([{ "path": "src/plugins/wobble.ts" }]);
    store
        .put(&format!("files:{owner}/{repo}#1@a"), &files.to_string())
        .unwrap();
    let names = Names::of(&store, &Config::default()).unwrap();
    assert!(names.found("src/plugins/wobble.ts in sift-apps").is_empty());
}

/// The hardest case there is: every path of this repository as if it came from a PR of yours.
#[test]
fn what_comes_with_sift_raises_no_false_alarm() {
    fn paths(dir: &std::path::Path, root: &std::path::Path, all: &mut Vec<Value>) {
        for entry in std::fs::read_dir(dir).unwrap().flatten() {
            let path = entry.path();
            let name = entry.file_name();
            if ["node_modules", "target", ".git", "dist"].contains(&name.to_string_lossy().as_ref())
            {
                continue;
            }
            if path.is_dir() {
                paths(&path, root, all);
            } else {
                let path = path.strip_prefix(root).unwrap().to_string_lossy();
                all.push(json!({ "path": path }));
            }
        }
    }
    let here = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let root = here.parent().unwrap();
    let mut all = Vec::new();
    for part in ["src", "scripts", "e2e", "src-tauri/src"] {
        paths(&root.join(part), root, &mut all);
    }
    assert!(all.len() > 300, "{}", all.len());
    let store = Store::memory();
    store
        .put("files:globex/web#3@abc", &Value::Array(all).to_string())
        .unwrap();
    let names = Names::of(&store, &Config::default()).unwrap();
    let mut alarms = Vec::new();
    let mut given = Vec::new();
    paths(&here.join("plugins"), root, &mut given);
    paths(&root.join("marketplace"), root, &mut given);
    let given = (given.iter().filter_map(|f| f["path"].as_str()))
        // The types name files of Sift, which is right to find. Nobody sends those in.
        .filter(|path| !path.ends_with(".d.ts") && !path.ends_with("README.md"))
        // A picture has no words.
        .filter(|path| !path.ends_with(".webp"));
    for path in given {
        let text = std::fs::read_to_string(root.join(path)).unwrap();
        let lines: Vec<&str> = text.lines().collect();
        for (n, line) in lines.iter().enumerate() {
            let what = names.found(line);
            let looks = crate::market::secrets::found(&lines, n);
            if !what.is_empty() || !looks.is_empty() {
                alarms.push(format!("{path}:{}: {what:?} {looks:?}", n + 1));
            }
        }
    }
    assert_eq!(alarms, Vec::<String>::new());
}
