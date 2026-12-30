use super::*;
use std::process::Command;
use std::{fs, path::PathBuf};

const DAY: u64 = 24 * 3600;
const NOW: u64 = 1_800_000_000;

/// A made-up folder with checkouts. Nothing in it is anyone's code.
struct Folder(PathBuf);
impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn run(dir: &Path, at: u64, args: &[&str]) {
    let date = format!("{at} +0000");
    let out = Command::new("/usr/bin/git")
        .current_dir(dir)
        .env("GIT_AUTHOR_DATE", &date)
        .env("GIT_COMMITTER_DATE", &date)
        .args(["-c", "user.name=Robin", "-c", "user.email=r@example.com"])
        .args(["-c", "commit.gpgsign=false"])
        .args(args)
        .output()
        .unwrap();
    assert!(out.status.success(), "{args:?}: {out:?}");
}

impl Folder {
    fn new(name: &str) -> Self {
        let root = std::env::temp_dir().join(format!("sift-puzzle-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        Self(root)
    }
    fn copies(&self) -> Vec<Copy> {
        let config = crate::config::Config {
            code: self.0.to_string_lossy().into(),
            ..Default::default()
        };
        crate::places::Places::of(&config, Path::new("/home/robin")).all()
    }
    fn repo(&self, slug: &str) -> PathBuf {
        let dir = self.0.join(slug.replace('/', "-"));
        fs::create_dir_all(&dir).unwrap();
        run(&dir, NOW, &["init", "--quiet", "--initial-branch=main"]);
        let url = format!("git@github.com:{slug}.git");
        run(&dir, NOW, &["remote", "add", "origin", &url]);
        dir
    }
}

/// Saves these files, and has the main branch of `origin` stand there, as after a fetch.
fn commit(dir: &Path, at: u64, title: &str, files: &[(&str, &str)]) {
    for (path, text) in files {
        let path = dir.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }
    run(dir, at, &["add", "--all"]);
    run(dir, at, &["commit", "--quiet", "-m", title]);
    run(dir, at, &["update-ref", "refs/remotes/origin/main", "HEAD"]);
}

fn code(line: &str) -> String {
    let mut all: Vec<String> = (1..=40).map(|n| format!("const row{n} = {n};")).collect();
    all[19] = line.into();
    all.join("\n") + "\n"
}
const WRONG: &str = "const total = sum - tax;";
const RIGHT: &str = "const total = sum + tax;";

fn everyone(_: &str, _: &str) -> bool {
    true
}

#[test]
fn a_fix_becomes_the_code_before_it_and_the_line_it_replaced() {
    let folder = Folder::new("one");
    let dir = folder.repo("acme/web");
    let at = NOW - 10 * DAY;
    commit(&dir, at, "feat: a cart", &[("src/cart.ts", &code(WRONG))]);
    let fixed = [("src/cart.ts", &*code(RIGHT)), ("src/cart.test.ts", "x")];
    commit(
        &dir,
        at,
        "fix(cart): add the tax, thanks @kim (#12)",
        &fixed,
    );
    let found = find(&folder.copies(), everyone, NOW);
    let [p] = &found.puzzles[..] else {
        panic!("{found:?}")
    };
    assert_eq!((&*p.repo, &*p.file), ("acme/web", "src/cart.ts"));
    assert_eq!(p.wrong, [20]);
    assert_eq!(p.lines[20 - p.start], WRONG);
    assert_eq!(p.now, [RIGHT]);
    assert_eq!(p.lines.len(), SHOWN);
    assert_eq!(p.why, "add the tax, thanks");
    let said = serde_json::to_string(&found).unwrap().to_lowercase();
    assert!(!said.contains("robin") && !said.contains("kim") && !said.contains("example"));
    let looked = Looked {
        repo: "acme/web".into(),
        fixes: 1,
        puzzles: 1,
    };
    assert_eq!(found.looked, [looked]);
}

#[test]
fn only_a_repository_you_allow_is_opened() {
    let folder = Folder::new("allowed");
    for slug in ["acme/web", "globex/web"] {
        let dir = folder.repo(slug);
        commit(&dir, NOW, "feat: a cart", &[("src/cart.ts", &code(WRONG))]);
        commit(&dir, NOW, "fix: the tax", &[("src/cart.ts", &code(RIGHT))]);
    }
    let found = find(&folder.copies(), |owner, _| owner == "globex", NOW);
    assert_eq!(found.looked.len(), 1);
    assert!(found.puzzles.iter().all(|p| p.repo == "globex/web"));
    assert_eq!(found.puzzles.len(), 1);
    let none = find(&folder.copies(), |_, _| false, NOW);
    assert!(none.looked.is_empty() && none.puzzles.is_empty());
}

#[test]
fn a_fix_that_nobody_could_see_in_the_lines_is_counted_but_gives_no_puzzle() {
    let folder = Folder::new("unclear");
    let dir = folder.repo("acme/web");
    let first = [
        ("src/cart.ts", &*code(WRONG)),
        ("src/pay.ts", &*code(WRONG)),
    ];
    commit(&dir, NOW, "feat: a cart", &first);
    let both = [
        ("src/cart.ts", &*code(RIGHT)),
        ("src/pay.ts", &*code(RIGHT)),
    ];
    commit(&dir, NOW, "fix: two files", &both);
    let import = code("import { a } from 'a';");
    commit(&dir, NOW, "chore: one", &[("src/cart.ts", &import)]);
    let other = code("import { b } from 'b';");
    commit(&dir, NOW, "fix: an import", &[("src/cart.ts", &other)]);
    let further = other.replace("const row1 = 1;", "const row1 = 1;\nconst more = 1;");
    commit(&dir, NOW, "fix: only adds", &[("src/cart.ts", &further)]);
    let indented = further.replace("const row9", "  const row9");
    commit(&dir, NOW, "fix: spaces", &[("src/cart.ts", &indented)]);
    commit(&dir, NOW, "fix: a style", &[("src/a.css", "a{}")]);
    let changed = indented.replace("row3 = 3", "row3 = 4");
    commit(&dir, NOW, "feat: no fix", &[("src/cart.ts", &changed)]);
    let found = find(&folder.copies(), everyone, NOW);
    assert_eq!(found.puzzles, []);
    assert_eq!(found.looked[0].fixes, 5);
}

#[test]
fn some_have_nothing_wrong_once_the_lines_have_stood_long_enough() {
    let folder = Folder::new("quiet");
    let dir = folder.repo("acme/web");
    let old = NOW - 200 * DAY;
    commit(&dir, old, "feat: a cart", &[("src/cart.ts", &code(WRONG))]);
    commit(&dir, old, "fix: the tax", &[("src/cart.ts", &code(RIGHT))]);
    // The very first commit is where git stops looking, so it says nothing about the lines from it.
    commit(
        &dir,
        old + DAY,
        "feat: all new",
        &[("src/cart.ts", &code(RIGHT).replace("row", "line"))],
    );
    let quiet = |now| {
        let all = find(&folder.copies(), everyone, now).puzzles;
        all.into_iter().filter(|p| p.wrong.is_empty()).count()
    };
    assert_eq!(quiet(NOW), 1);
    assert_eq!(quiet(old + 30 * DAY), 0);
}

#[test]
fn looking_changes_nothing_in_the_checkout() {
    let folder = Folder::new("still");
    let dir = folder.repo("acme/web");
    let files = [
        ("src/cart.ts", &*code(WRONG)),
        (".gitattributes", "*.ts diff=made\n"),
    ];
    commit(&dir, NOW, "feat: a cart", &files);
    commit(&dir, NOW, "fix: the tax", &[("src/cart.ts", &code(RIGHT))]);
    // Settings of the repository itself that would run a program.
    let mark = folder.0.join("ran");
    let touch = format!("touch {}", mark.display());
    for key in ["diff.external", "core.fsmonitor", "diff.made.textconv"] {
        run(&dir, NOW, &["config", key, &touch]);
    }
    let before = fs::read(dir.join(".git/index")).unwrap();
    assert_eq!(find(&folder.copies(), everyone, NOW).puzzles.len(), 1);
    assert!(!mark.exists());
    assert_eq!(fs::read(dir.join(".git/index")).unwrap(), before);
}

#[test]
fn a_line_of_code_that_looks_like_a_header_is_still_a_line() {
    let id = "a".repeat(40);
    let text = format!(
        "{id}\ndiff --git a/src/a.ts b/src/a.ts\nindex 1..2 100644\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -4 +4,2 @@ fn\n--- count;\n+++ count;\n+done();\n"
    );
    let all = patch::commits(&text);
    let (path, change) = patch::clear(&all[0].1).unwrap();
    assert_eq!((path, &change.gone[..]), ("src/a.ts", &[4][..]));
    assert_eq!(change.came, ["++ count;", "done();"]);
}

#[test]
fn the_fault_is_always_among_the_lines_shown() {
    for id in ["0000000", "0000017", "fffffff", "1234567"] {
        for (first, all) in [(1, 9), (9, 9), (1, 400), (200, 400), (400, 400)] {
            let start = begin(id, first, first, all);
            assert!(
                start >= 1 && start <= first && first < start + SHOWN,
                "{id} {first} {all}"
            );
        }
    }
}

#[test]
fn the_reason_keeps_its_words_and_loses_numbers_and_names() {
    for (title, said) in [
        ("fix: the total is rounded (#482)", "the total is rounded"),
        ("Fix the total for @kim", "Fix the total for"),
        ("hotfix(pay): #12 pay once", "pay once"),
    ] {
        assert_eq!(words_of(title), said);
    }
}
