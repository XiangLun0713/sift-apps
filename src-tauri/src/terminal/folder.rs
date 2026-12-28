//! Which folder a shell starts in. It is worked out here from the PR, so no page can name one.

use crate::{
    about::About,
    handoff::{self, branch, git},
    pr::PrRef,
    store::Store,
};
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
            here: fork.is_none(),
            commit: fork.unwrap_or_default().into(),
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
