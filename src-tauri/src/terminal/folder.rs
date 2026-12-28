//! Which folder a shell starts in. It is worked out here from the PR, so no page can name one.

use crate::{
    github,
    handoff::{self, git},
    pr::PrRef,
    store::Store,
};
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, PartialEq)]
pub struct Place {
    pub folder: PathBuf,
    /// Your copy is often on another branch than the PR.
    pub branch: String,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Found {
    /// Your own copy of the repository.
    pub yours: Place,
    /// Whether that copy is on the branch of the PR.
    pub on_it: bool,
    /// A folder that already has the branch of the PR, when it is not the same one.
    pub own: Option<Place>,
}

/// What a PR is called on GitHub: the branch it comes from, and its author when that is not you.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct About {
    pub branch: String,
    pub author: Option<String>,
    /// False when GitHub did not say who wrote it. That is not the same as you.
    pub known: bool,
    /// The newest commit, for a branch that is not known to be in this repository. One of a fork can be called `main`,
    /// which is not your `main`.
    pub fork: Option<String>,
}

impl About {
    /// Whether the branch of that name in this folder is the one of the PR.
    fn is_in(&self, folder: &Path) -> bool {
        self.fork.as_ref().is_none_or(|commit| {
            !commit.is_empty()
                && git(folder, &["merge-base", "--is-ancestor", commit, "HEAD"]).is_ok()
        })
    }
}

fn about_in(queue: &Value, raw: &Value) -> About {
    let author = raw["author"]["login"].as_str().unwrap_or_default();
    let commit = raw["headRefOid"].as_str().unwrap_or_default();
    About {
        known: !author.is_empty(),
        fork: (raw["isCrossRepository"] != false).then(|| commit.into()),
        branch: raw["headRefName"].as_str().unwrap_or_default().into(),
        author: (!author.is_empty() && queue["me"].as_str() != Some(author)).then(|| author.into()),
    }
}

/// From the list that is stored. A PR that is not in it, such as one from a link, is asked for.
pub fn about(store: &Store, pr: &PrRef) -> About {
    let queue: Value = (store.get("queue"))
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    let listed = (["asked", "mine", "agents"].iter())
        .filter_map(|list| queue[list].as_array())
        .flatten()
        .find(|raw| PrRef::of(raw) == *pr);
    match listed {
        Some(raw) => about_in(&queue, raw),
        None => about_in(&queue, &github::one(pr).unwrap_or_default()),
    }
}

/// The branch a folder is on, or the commit when it is on none.
pub fn branch(folder: &Path) -> String {
    let said = |args: &[&str]| git(folder, args).map(|s| s.trim().to_string());
    said(&["symbolic-ref", "--short", "-q", "HEAD"])
        .or_else(|_| said(&["rev-parse", "--short", "HEAD"]).map(|c| format!("commit {c}")))
        .unwrap_or_default()
}

/// `all` is the folder that holds your checkouts.
pub fn find(store: &Store, all: &Path, pr: &PrRef, about: &About) -> Result<Found, String> {
    let folder = handoff::checkout(store, all, pr)?;
    let list = git(&folder, &["worktree", "list", "--porcelain"]).unwrap_or_default();
    let yours = Place {
        branch: branch(&folder),
        folder,
    };
    let head = &about.branch;
    let same = !head.is_empty() && yours.branch == *head;
    let on_it = same && about.is_in(&yours.folder);
    let own = (!head.is_empty() && !same)
        .then(|| handoff::has_branch(&list, head))
        .flatten()
        .filter(|dir| dir.is_dir() && about.is_in(dir))
        .map(|folder| Place {
            folder,
            branch: head.clone(),
        });
    Ok(Found { yours, on_it, own })
}

/// With `~` for your own folder, as people write it.
pub fn short(folder: &Path, home: Option<&Path>) -> String {
    match home.and_then(|h| folder.strip_prefix(h).ok()) {
        Some(rest) if rest.as_os_str().is_empty() => "~".into(),
        Some(rest) => format!("~/{}", rest.display()),
        None => folder.display().to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;

    fn pr(repo: &str, number: u64) -> PrRef {
        PrRef {
            owner: "acme".into(),
            repo: repo.into(),
            number,
        }
    }

    #[test]
    fn finds_your_copy_and_the_folder_of_the_pr() {
        let root = std::env::temp_dir().join(format!("sift-folder-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let web = root.join("web");
        fs::create_dir_all(&web).unwrap();
        let who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        let origin = "https://github.com/acme/web.git";
        git(&web, &["init", "-q", "-b", "main"]).unwrap();
        git(&web, &["remote", "add", "origin", origin]).unwrap();
        let commit = ["commit", "-q", "--allow-empty", "-m", "x"];
        git(&web, &[&who[..], &commit].concat()).unwrap();
        let store = Store::memory();
        let about = |head: &str, fork: Option<&str>| About {
            branch: head.into(),
            fork: fork.map(Into::into),
            ..About::default()
        };
        let look = |head: &str| find(&store, &root, &pr("web", 1), &about(head, None));

        let found = look("feat/a").unwrap();
        assert_eq!((&found.yours.folder, &*found.yours.branch), (&web, "main"));
        assert_eq!(found.own, None);
        // On the branch of the PR already, so there is nowhere else to go.
        assert_eq!(look("main").unwrap().own, None);
        assert!(look("main").unwrap().on_it && !found.on_it);
        assert_eq!(look("").unwrap().own, None);

        let tree = web.join(".claude/worktrees/pr-1");
        let to = tree.to_string_lossy();
        git(&web, &["worktree", "add", "-q", "-b", "feat/a", &to]).unwrap();
        let own = look("feat/a").unwrap().own.unwrap();
        assert_eq!(own.branch, "feat/a");
        assert_eq!(own.folder.canonicalize().ok(), tree.canonicalize().ok());
        assert_eq!(branch(&own.folder), "feat/a");

        // A branch of a fork has the same name. It is this one only when the commit of the PR is in it.
        let fork = |head: &str, commit: &str| {
            find(&store, &root, &pr("web", 1), &about(head, Some(commit))).unwrap()
        };
        let here = git(&web, &["rev-parse", "HEAD"]).unwrap();
        let elsewhere = "1234567890123456789012345678901234567890";
        assert!(fork("feat/a", here.trim()).own.is_some());
        assert!(fork("main", here.trim()).on_it);
        for commit in [elsewhere, ""] {
            assert_eq!(fork("feat/a", commit).own, None);
            assert!(!fork("main", commit).on_it);
        }

        git(&web, &["checkout", "-q", "--detach"]).unwrap();
        assert!(branch(&web).starts_with("commit "));
        // The same name at another owner is another repository.
        let other = PrRef {
            owner: "globex".into(),
            ..pr("web", 1)
        };
        assert!(find(&store, &root, &other, &about("main", None)).is_err());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn names_the_author_unless_it_is_you() {
        let raw = |number: u64, login: &str| {
            json!({
                "repository": { "name": "web", "owner": { "login": "acme" } },
                "number": number, "headRefName": "feat/a", "author": { "login": login },
            })
        };
        let queue = json!({ "me": "robin", "asked": [raw(1, "kim")], "mine": [raw(2, "robin")] });
        let store = Store::memory();
        store.put("queue", &queue.to_string()).unwrap();
        let said = |n: u64| about(&store, &pr("web", n));
        assert_eq!(said(1).author.as_deref(), Some("kim"));
        assert_eq!((said(2).author, &*said(2).branch), (None, "feat/a"));
        assert!(said(1).known && said(2).known);
        // GitHub gives no author for an account that is gone, and nothing when it cannot be reached.
        assert!(!about_in(&queue, &json!({ "author": null })).known && !About::default().known);
        let fork = |raw: Value| about_in(&queue, &raw).fork;
        assert_eq!(fork(json!({ "isCrossRepository": false })), None);
        let theirs = json!({ "isCrossRepository": true, "headRefOid": "abc" });
        assert_eq!(fork(theirs).as_deref(), Some("abc"));
    }

    #[test]
    fn a_folder_is_written_as_people_do() {
        let home = Path::new("/home/robin");
        for (folder, text) in [
            ("/home/robin/code/web", "~/code/web"),
            ("/home/robin", "~"),
            ("/home/robinson/web", "/home/robinson/web"),
            ("/srv/web", "/srv/web"),
        ] {
            assert_eq!(short(Path::new(folder), Some(home)), text);
        }
        assert_eq!(short(Path::new("/srv/web"), None), "/srv/web");
    }
}
