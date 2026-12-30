//! Where the AI you chose starts, and what it is told. The code there is that of the PR, or it does not start.

use super::{branch, git, has_branch};
use crate::{about::About, pr::PrRef};
use std::path::{Path, PathBuf};

/// Runs in the tab, so you see it work. When git fails, the tab stays open as a normal shell.
/// The values come in as arguments and are never part of the script.
/// `$pull` is empty for a branch of this repository. Otherwise it is the number of the PR, whose code GitHub keeps here
/// under that number also when the branch is in a fork.
pub const SCRIPT: &str = r#"
stay() { printf '\nThe AI session was not started, because the branch could not be set up.\n'; exec "${SHELL:-/bin/zsh}" -l; }
where=$1 branch=$2 pull=$3 name=$4 ask=$5 program=$6 how=$7
if [ ! -d "$where" ]; then
  if [ -n "$pull" ]; then
    git fetch origin "refs/pull/$pull/head" || stay
    commit=$(git rev-parse FETCH_HEAD) || stay
    if git show-ref --verify --quiet "refs/heads/$branch"
    then
      git worktree add "$where" "$branch" || stay
      # Yours from the last time. It only ever gets newer, and nothing in it is lost.
      git -C "$where" merge --ff-only "$commit" || stay
    else
      # It follows nothing, so no push from here reaches a branch of the same name.
      git worktree add --no-track -b "$branch" "$where" "$commit" || stay
    fi
  else
    git fetch origin "+refs/heads/$branch:refs/remotes/origin/$branch" || stay
    if git show-ref --verify --quiet "refs/heads/$branch"
    then git worktree add "$where" "$branch" || stay
    else
      # A checkout that follows only one branch refuses --track.
      git worktree add --no-track -b "$branch" "$where" "origin/$branch" || stay
      git config "branch.$branch.remote" origin
      git config "branch.$branch.merge" "refs/heads/$branch"
    fi
  fi
fi
cd "$where" || stay
commit=$(git rev-parse HEAD) || stay
ask="$ask

The checkout is on $(git branch --show-current) at commit $commit."
# Some of them are scripts that look for node, and this shell has read none of your settings.
PATH="$(dirname "$program"):/opt/homebrew/bin:/usr/local/bin:$PATH"
case $how in
  name) exec "$program" --name "$name" "$ask" ;;
  *) exec "$program" ${how:+"$how"} "$ask" ;;
esac
"#;

pub struct Start {
    /// It is made when it is not there.
    place: PathBuf,
    /// The branch it gets then.
    branch: String,
    /// Whether the code comes from the PR itself, because its branch may be in a fork.
    pull: bool,
    /// What the PR calls its branch.
    head: String,
}

impl Start {
    pub fn of(repo: &Path, pr: &PrRef, about: &About) -> Result<Self, String> {
        let head = &about.branch;
        let odd =
            || head.starts_with('-') || git(repo, &["check-ref-format", "--branch", head]).is_err();
        if !head.is_empty() && odd() {
            return Err("The branch has an unusual name".into());
        }
        let own = format!("pr-{}", pr.number);
        let made = repo.join(".claude/worktrees").join(&own);
        let list = git(repo, &["worktree", "list", "--porcelain"])?;
        let pull = !about.here || head.is_empty();
        let start = |place| Self {
            place,
            branch: if pull { own.clone() } else { head.clone() },
            pull,
            head: head.clone(),
        };
        let known = has_branch(&list, head).filter(|d| d.is_dir() && about.is_in(d));
        if let Some(place) = known {
            return Ok(start(place));
        }
        if !made.exists() {
            return Ok(start(made));
        }
        // Without this git would answer for the checkout around it.
        let on = made.join(".git").exists().then(|| branch(&made));
        if on.as_ref() == Some(&own) && about.reaches(&made) {
            return Ok(start(made));
        }
        let has = match on {
            Some(on) if on == own => "an older version of the PR, or other code".into(),
            Some(on) if !on.is_empty() => format!("{on}, which is not the code of the PR"),
            _ => "something else".into(),
        };
        Err(format!(
            "{} has {has}. Update that folder or move it away, then try again",
            made.display()
        ))
    }

    /// For the script, in its order.
    pub fn args(&self, pr: &PrRef, blockers: &[String], program: &Path, how: &str) -> [String; 7] {
        let number = pr.number.to_string();
        [
            self.place.to_string_lossy().into(),
            self.branch.clone(),
            if self.pull {
                number.clone()
            } else {
                String::new()
            },
            format!("#{number} {}", self.head).trim_end().into(),
            self.ask(pr, blockers),
            program.to_string_lossy().into(),
            how.into(),
        ]
    }

    /// Facts only. What people wrote on the PR is left for the AI to read there, so it cannot act as an order.
    fn ask(&self, pr: &PrRef, blockers: &[String]) -> String {
        let list: String = blockers.iter().map(|b| format!("- {b}\n")).collect();
        let state = if list.is_empty() {
            String::from("Sift found nothing that blocks it.")
        } else {
            format!("What blocks it now:\n{list}")
        };
        let at = if self.pull {
            "The branch of the PR may be in a fork, so a push from this checkout does not reach it by itself."
        } else {
            "The checkout is on the branch of the PR."
        };
        format!(
            "This is my pull request https://github.com/{}/{}/pull/{}, and you are in a checkout of its code. {at}\n\n{state}\n\nFirst check that the checkout has the newest commit of the PR. Then look at each point with gh and in the code, and tell me what you would change. Don't change code, push, or post on GitHub until I say so.",
            pr.owner, pr.repo, pr.number
        )
    }
}

#[cfg(test)]
mod tests;
