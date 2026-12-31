use super::*;
use std::{fs, os::unix::fs::PermissionsExt, process::Command};

/// A repository with `main` and `feat/a`, a pull request from a fork whose branch is called `main` too, and your clone.
struct World {
    root: PathBuf,
    repo: PathBuf,
    /// The newest commit of the fork.
    theirs: String,
    main: String,
}

/// Git as you have it, because Sift's own way to read takes nothing from another place.
fn said(dir: &Path, args: &[&str]) -> String {
    let out = Command::new("/usr/bin/git")
        .current_dir(dir)
        .args(args)
        .output()
        .unwrap();
    assert!(out.status.success(), "{args:?}: {out:?}");
    String::from_utf8_lossy(&out.stdout).trim().into()
}

fn commit(dir: &Path, what: &str) -> String {
    let who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
    let args = ["commit", "-q", "--allow-empty", "-m", what];
    said(dir, &[&who[..], &args].concat());
    said(dir, &["rev-parse", "HEAD"])
}

impl World {
    fn new(name: &str) -> Self {
        let root = std::env::temp_dir().join(format!("sift-start-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let (origin, repo) = (root.join("origin"), root.join("repo"));
        fs::create_dir_all(&origin).unwrap();
        said(&origin, &["init", "-q", "-b", "main"]);
        let main = commit(&origin, "x");
        said(&origin, &["branch", "feat/a"]);
        let (from, to) = (origin.to_string_lossy(), repo.to_string_lossy());
        said(&root, &["clone", "-q", "--single-branch", &from, &to]);
        let mut world = Self {
            theirs: String::new(),
            root,
            repo,
            main,
        };
        world.theirs = world.pushed("theirs");
        world
    }
    /// A new commit in the fork, which GitHub shows in the repository under the number of the PR.
    fn pushed(&self, what: &str) -> String {
        let origin = self.root.join("origin");
        let has = git(&origin, &["show-ref", "--verify", "refs/pull/1/head"]).is_ok();
        let from = if has { "refs/pull/1/head" } else { "main" };
        said(&origin, &["checkout", "-q", "--detach", from]);
        let made = commit(&origin, what);
        said(&origin, &["update-ref", "refs/pull/1/head", &made]);
        said(&origin, &["checkout", "-q", "main"]);
        made
    }
    fn made(&self) -> PathBuf {
        self.repo.join(".claude/worktrees/pr-1")
    }
    /// The branch and the commit that Claude Code starts on, and all it is told. The script is the real one.
    fn opens(&self, about: &About) -> Result<(String, String, String), String> {
        let start = Start::of(&self.repo, &pr(), about)?;
        let bin = self.root.join("bin");
        fs::create_dir_all(&bin).unwrap();
        let fake = bin.join("claude");
        let text =
            "#!/bin/sh\ngit branch --show-current\ngit rev-parse HEAD\nprintf '%s|' \"$@\"\n";
        fs::write(&fake, text).unwrap();
        fs::set_permissions(&fake, fs::Permissions::from_mode(0o755)).unwrap();
        let out = Command::new("/bin/sh")
            .current_dir(&self.repo)
            // Where git fails, the tab stays open as a shell. This one ends at once.
            .env("SHELL", "/usr/bin/true")
            .args(["-c", SCRIPT, "sift"])
            .args(start.args(&pr(), &[ODD.into()], &fake, "name"))
            .output()
            .unwrap();
        let said = String::from_utf8_lossy(&out.stdout).into_owned();
        let from = said.find("--name").ok_or_else(|| said.clone())?;
        // Git may say something first.
        let mut before = said[..from].lines().rev();
        let (at, on) = (before.next().unwrap(), before.next().unwrap());
        Ok((on.into(), at.into(), said[from..].into()))
    }
    fn fork(&self) -> About {
        About {
            branch: "main".into(),
            commit: self.theirs.clone(),
            ..About::default()
        }
    }
}

impl Drop for World {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

const ODD: &str = "it's $(touch hacked) `id`\n\"two\"";

fn pr() -> PrRef {
    PrRef {
        owner: "acme".into(),
        repo: "web".into(),
        number: 1,
    }
}

#[test]
fn a_branch_of_the_repository_is_set_up_once_and_text_stays_as_it_is() {
    let world = World::new("own");
    let about = About {
        branch: "feat/a".into(),
        commit: world.main.clone(),
        here: true,
        ..About::default()
    };
    // The second time, the folder is already there.
    for _ in 0..2 {
        let (on, at, told) = world.opens(&about).unwrap();
        assert_eq!((&*on, &at), ("feat/a", &world.main));
        assert!(told.starts_with("--name|#1 feat/a|This is my pull request"));
        assert!(told.contains(ODD), "{told}");
        let end = format!("The checkout is on feat/a at commit {at}.|");
        assert!(told.ends_with(&end), "{told}");
    }
    assert_eq!(
        said(&world.repo, &["config", "branch.feat/a.merge"]),
        "refs/heads/feat/a"
    );
    assert!(!world.repo.join("hacked").exists() && !world.made().join("hacked").exists());
}

#[test]
fn a_fork_with_a_branch_called_as_yours_opens_its_own_code() {
    let world = World::new("fork");
    assert_eq!(said(&world.repo, &["branch", "--show-current"]), "main");
    for _ in 0..2 {
        let (on, at, told) = world.opens(&world.fork()).unwrap();
        assert_eq!((&*on, &at), ("pr-1", &world.theirs));
        assert!(told.contains(&format!("on pr-1 at commit {at}.")), "{told}");
    }
    // Your own is as it was, and a push from there has nowhere to go.
    assert_eq!(said(&world.repo, &["rev-parse", "main"]), world.main);
    assert!(git(&world.repo, &["config", "branch.pr-1.merge"]).is_err());
    assert!(git(&world.repo, &["config", "branch.pr-1.remote"]).is_err());
}

#[test]
fn also_when_the_branch_is_checked_out_nowhere_or_github_said_nothing() {
    let world = World::new("nowhere");
    said(&world.repo, &["checkout", "-q", "--detach"]);
    let (on, at, _) = world.opens(&world.fork()).unwrap();
    assert_eq!((&*on, &at), ("pr-1", &world.theirs));

    let world = World::new("silent");
    let (on, at, _) = world.opens(&About::default()).unwrap();
    assert_eq!((&*on, &at), ("pr-1", &world.theirs));
    // It is there now, and nobody can say if it is the code of the PR.
    assert!(world.opens(&About::default()).is_err());
}

#[test]
fn your_copy_of_a_fork_is_used_once_it_has_its_newest_commit() {
    let world = World::new("copy");
    let from = "refs/pull/1/head";
    said(&world.repo, &["pull", "-q", "--ff-only", "origin", from]);
    let (on, at, _) = world.opens(&world.fork()).unwrap();
    assert_eq!((&*on, &at), ("main", &world.theirs));
    assert!(!world.made().exists());
}

#[test]
fn a_folder_with_other_code_is_named_and_left_alone() {
    let world = World::new("other");
    let made = world.made();
    let to = made.to_string_lossy();
    said(&world.repo, &["worktree", "add", "-q", "-b", "else", &to]);
    let own = About {
        branch: "feat/a".into(),
        here: true,
        ..About::default()
    };
    for about in [world.fork(), own] {
        let why = world.opens(&about).unwrap_err();
        assert!(why.contains("pr-1 has else, which is not"), "{why}");
    }
    assert_eq!(said(&made, &["branch", "--show-current"]), "else");
    // Not a checkout at all. The one around it is on `main`, as the fork is.
    said(&world.repo, &["worktree", "remove", &to]);
    fs::create_dir_all(&made).unwrap();
    let why = world.opens(&world.fork()).unwrap_err();
    assert!(why.contains("pr-1 has something else"), "{why}");
}

#[test]
fn after_a_push_to_the_fork_the_old_folder_is_not_used() {
    let mut world = World::new("push");
    world.opens(&world.fork()).unwrap();
    world.theirs = world.pushed("more");
    let why = world.opens(&world.fork()).unwrap_err();
    assert!(why.contains("an older version"), "{why}");
    // Once it is gone, its branch goes on to the newest commit.
    let to = world.made();
    said(&world.repo, &["worktree", "remove", &to.to_string_lossy()]);
    let (on, at, _) = world.opens(&world.fork()).unwrap();
    assert_eq!((&*on, &at), ("pr-1", &world.theirs));
    // With a commit of your own in it, nothing is moved and Claude Code does not start.
    commit(&to, "mine");
    said(&world.repo, &["worktree", "remove", &to.to_string_lossy()]);
    let mine = said(&world.repo, &["rev-parse", "pr-1"]);
    world.theirs = world.pushed("and more");
    assert!(world.opens(&world.fork()).is_err());
    assert_eq!(said(&world.repo, &["rev-parse", "pr-1"]), mine);
}

#[test]
fn a_name_that_git_could_take_for_an_option_is_refused() {
    let world = World::new("name");
    for name in ["-x", "a b", "a..b"] {
        let about = About {
            branch: name.into(),
            ..world.fork()
        };
        assert!(Start::of(&world.repo, &pr(), &about).is_err(), "{name}");
    }
}
