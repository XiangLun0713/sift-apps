//! A branch you pushed becomes a PR. Claude may write the words, you change and send them. Only branches at your
//! owners, and only the commit you looked at.

use crate::{
    ai::Job,
    app::{config, may_read, sent},
    feature, github,
    pr::{PrRef, is_name},
    questions,
    store::Store,
};
use look::Look;
use pushed::Pushed;
pub use pushed::{Repo, repos};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, State};

mod look;
mod pushed;
pub mod stack;
mod words;

feature![
    pushed_branches,
    look_at_branch,
    write_words,
    open_pull_request
];

/// A branch without a PR. It has the number 0 wherever a PR is named.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Branch {
    pub owner: String,
    pub repo: String,
    pub branch: String,
}

fn ours(app: &AppHandle, at: &Branch) -> Result<(), String> {
    if !is_name(&at.repo) || !is_branch(&at.branch) {
        return Err("This is not a branch".into());
    }
    crate::app::ours(app, &at.pr(0))
}

/// The names git allows, as far as they matter in an address or a search.
fn is_branch(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with(['-', '/'])
        && !name.contains("..")
        && !name
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || "~^:?*[\\".contains(c))
}

impl Branch {
    /// Another branch of the same repository.
    fn named(&self, branch: &str) -> Self {
        Self {
            branch: branch.into(),
            ..self.clone()
        }
    }

    fn pr(&self, number: u64) -> PrRef {
        PrRef {
            owner: self.owner.clone(),
            repo: self.repo.clone(),
            number,
        }
    }
}

/// Your branches of the last month that have no PR, the newest first. `me` is your login.
#[tauri::command(async)]
fn pushed_branches(
    app: AppHandle,
    store: State<'_, Store>,
    me: String,
) -> Result<Vec<Pushed>, String> {
    pushed::all(&store, &config(&app)?, &me)
}

/// What a PR from this branch into `base` would hold.
#[tauri::command(async)]
fn look_at_branch(
    app: AppHandle,
    store: State<'_, Store>,
    at: Branch,
    base: String,
    commit: String,
) -> Result<Look, String> {
    ours(&app, &at)?;
    look::look(&store, &at, &base, &commit)
}

/// A title and a description by Claude. `pr` is the PR as it would be, with the number 0.
#[tauri::command(async)]
fn write_words(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Value,
    commits: Vec<String>,
    template: String,
) -> Result<Value, String> {
    may_read(&app, &pr, Job::Write)?;
    let files = github::files(&store, &pr)?;
    words::write(&store, &pr, &files, &commits, &template)
}

#[derive(Deserialize)]
struct New {
    /// The commit that was on screen.
    commit: String,
    base: String,
    title: String,
    body: String,
    draft: bool,
    people: Vec<String>,
    teams: Vec<String>,
    images: Vec<github::Image>,
}

#[derive(Debug, Serialize)]
struct Opened {
    number: u64,
    /// The PR is open, but something else you asked for did not work.
    warning: String,
}

/// Opens the PR, then asks the reviewers.
#[tauri::command(async)]
fn open_pull_request(
    app: AppHandle,
    store: State<'_, Store>,
    at: Branch,
    new: New,
) -> Result<Opened, String> {
    ours(&app, &at)?;
    let done = open(&at, &new);
    let what = format!("new PR in {}/{}", at.owner, at.repo);
    sent(
        &app,
        &what,
        done.as_ref().map(|_| ()).map_err(String::clone),
    )?;
    let done = done?;
    keep_answers(&store, &at, &new.commit, &new.base, done.number);
    Ok(done)
}

fn payload(at: &Branch, new: &New) -> Result<Value, String> {
    let title = new.title.trim();
    if title.is_empty() {
        return Err("A PR needs a title".into());
    }
    if !is_branch(&new.base) || new.base == at.branch {
        return Err("Choose another branch for it to go into".into());
    }
    Ok(json!({
        "title": title, "body": new.body, "head": at.branch, "base": new.base, "draft": new.draft,
    }))
}

/// Why the branch cannot be opened any more, when it changed since you looked at it.
fn changed(now: &Value, commit: &str) -> Option<&'static str> {
    if now["target"]["oid"].as_str().is_none() {
        return Some("The branch is gone, so nothing was opened.");
    }
    if now["target"]["oid"] != commit {
        return Some(
            "The branch has newer commits, so nothing was opened. Look at them and open it again.",
        );
    }
    pushed::is_open(now).then_some("This branch has an open PR already.")
}

fn open(at: &Branch, new: &New) -> Result<Opened, String> {
    let body = payload(at, new)?;
    if let Some(why) = changed(&pushed::ask(at)?["ref"], &new.commit) {
        return Err(why.into());
    }
    let pulls = format!("repos/{}/{}/pulls", at.owner, at.repo);
    let post = |url: &str, body: &Value| {
        github::answer(&["api", url, "--method", "POST", "--input", "-"], body)
    };
    let made: Value = serde_json::from_str(&post(&pulls, &body)?).map_err(|e| e.to_string())?;
    let number = made["number"]
        .as_u64()
        .ok_or("GitHub did not say which PR it opened")?;
    let mut warnings = Vec::new();
    if !new.people.is_empty() || !new.teams.is_empty() {
        let who = json!({ "reviewers": new.people, "team_reviewers": new.teams });
        if let Err(e) = post(&format!("{pulls}/{number}/requested_reviewers"), &who) {
            warnings.push(format!(
                "#{number} is open, but nobody was asked to review it. {e}"
            ));
        }
    }
    // Pictures need a PR to go to.
    if !new.images.is_empty() {
        match github::with_pictures(&at.pr(number), "edit", &new.body, &new.images) {
            Ok(warning) if warning.is_empty() => {}
            Ok(e) | Err(e) => warnings.push(format!("#{number} is open. {e}")),
        }
    }
    Ok(Opened {
        number,
        warning: warnings.join(" "),
    })
}

/// What Claude asked about the branch counts for the PR too, because the code is the same.
fn keep_answers(store: &Store, at: &Branch, commit: &str, base: &str, number: u64) {
    let Some(files) = store.get(&github::files_key_into(&at.pr(0), commit, base)) else {
        return;
    };
    let key = |n: u64| questions::key(&json!({ "number": n }), &files);
    if let Some(said) = store.get(&key(0)) {
        let _ = store.put(&key(number), &said);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at() -> Branch {
        Branch {
            owner: "acme".into(),
            repo: "web".into(),
            branch: "fix/empty".into(),
        }
    }

    fn new(title: &str, base: &str) -> New {
        New {
            commit: "abc".into(),
            base: base.into(),
            title: title.into(),
            body: "Why".into(),
            draft: true,
            people: vec![],
            teams: vec![],
            images: vec![],
        }
    }

    #[test]
    fn a_pr_goes_out_with_your_words_and_never_without_a_title_or_into_itself() {
        assert_eq!(
            payload(&at(), &new(" Say it ", "main")).unwrap(),
            json!({ "title": "Say it", "body": "Why", "head": "fix/empty", "base": "main", "draft": true })
        );
        for (title, base) in [(" ", "main"), ("a", ""), ("a", "fix/empty"), ("a", "x y")] {
            assert!(payload(&at(), &new(title, base)).is_err(), "{title} {base}");
        }
    }

    #[test]
    fn only_the_commit_you_looked_at_is_opened_and_only_once() {
        let now = |oid: Option<&str>, prs: Value| json!({ "target": { "oid": oid }, "associatedPullRequests": { "nodes": prs } });
        let closed = json!([{ "state": "CLOSED", "headRefOid": "old" }]);
        assert_eq!(changed(&now(Some("abc"), closed.clone()), "abc"), None);
        assert!(changed(&now(Some("def"), closed), "abc").is_some());
        assert!(changed(&Value::Null, "abc").is_some());
        let open = json!([{ "state": "OPEN", "headRefOid": "abc" }]);
        assert!(changed(&now(Some("abc"), open), "abc").is_some());
    }

    #[test]
    fn names_that_could_mean_something_else_are_refused() {
        for good in ["main", "fix/empty-basket", "robin/#12", "ünï"] {
            assert!(is_branch(good), "{good}");
        }
        for bad in ["", "-x", "/x", "a..b", "a b", "a:b", "a?b", "a\nb"] {
            assert!(!is_branch(bad), "{bad}");
        }
    }

    #[test]
    fn the_same_code_is_not_asked_about_again_once_it_is_a_pr() {
        let store = Store::memory();
        store
            .put(&github::files_key_into(&at().pr(0), "abc", "main"), "[1]")
            .unwrap();
        let key = |n: u64| questions::key(&json!({ "number": n }), "[1]");
        store.put(&key(0), "said").unwrap();
        keep_answers(&store, &at(), "abc", "main", 7);
        assert_eq!(store.get(&key(7)).as_deref(), Some("said"));
    }

    #[test]
    fn claude_reads_the_changes_for_the_target_on_screen_also_after_going_back_to_it() {
        let store = Store::memory();
        // main, then release, and then main again, which is not looked at twice.
        for (base, files) in [("main", "[1]"), ("release", "[1,2]")] {
            let key = github::files_key_into(&at().pr(0), "abc", base);
            store.put(&key, files).unwrap();
        }
        let pr = |base: &str| json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": 0, "headRefOid": "abc", "baseRefName": base });
        assert_eq!(github::files(&store, &pr("main")).unwrap(), "[1]");
        assert_eq!(github::files(&store, &pr("release")).unwrap(), "[1,2]");
    }
}
