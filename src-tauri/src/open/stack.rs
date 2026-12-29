//! A stack of PRs, made one step at a time: a branch for each layer, a PR into the one below, or another target for a
//! PR that is open already. Each step looks at GitHub first, so one that was done before is not done twice. Nothing here
//! deletes, and nothing moves a branch that is there.

use super::{Branch, New, Opened, changed, is_branch, open, ours, pushed};
use crate::{
    app::{self, config, sent},
    feature, github,
    pr::PrRef,
    stacks,
};
use serde_json::{Value, json};
use tauri::AppHandle;

feature![
    check_names,
    make_branch,
    open_layer,
    set_target,
    can_join,
    join_stack
];

const LOOK: &str = "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){viewerDidAuthor state headRefOid headRefName baseRefName isCrossRepository isInMergeQueue stack{size}}}}";
const VERSION: &str = "X-GitHub-Api-Version: 2026-03-10";
const OFF: &str = "Joining PRs on GitHub is off";

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

/// Why a new branch cannot have this name, or nothing. `there` is what GitHub knows under it.
fn wrong(name: &str, there: &Value) -> String {
    if !is_branch(name) {
        return format!("“{name}” is not a name for a branch");
    }
    if there["target"]["oid"].is_string() {
        return format!("There is a branch {name} already");
    }
    String::new()
}

/// What is wrong with each name for a new branch. Empty for one that is free.
#[tauri::command(async)]
fn check_names(app: AppHandle, at: Branch, names: Vec<String>) -> Result<Vec<String>, String> {
    ours(&app, &at)?;
    pushed::each(&names, |name| {
        if !is_branch(name) {
            return Ok(wrong(name, &Value::Null));
        }
        Ok(wrong(name, &pushed::ask(&at.named(name))?["ref"]))
    })
    .into_iter()
    .collect()
}

/// Whether the branch has to be made. One that holds this very commit was made before.
fn has_to_be_made(name: &str, there: &Value, commit: &str) -> Result<bool, String> {
    match there["target"]["oid"].as_str() {
        None => Ok(true),
        Some(oid) if oid == commit => Ok(false),
        Some(_) => Err(format!(
            "There is a branch {name} already with other code. Sift left it alone."
        )),
    }
}

/// Makes the branch of a layer at one commit of the branch `at`. `tip` is the newest one you looked at.
#[tauri::command(async)]
fn make_branch(
    app: AppHandle,
    at: Branch,
    tip: String,
    name: String,
    commit: String,
) -> Result<(), String> {
    ours(&app, &at)?;
    if !is_branch(&name) || name == at.branch || !github::is_commit(&commit) {
        return Err("This is not a branch".into());
    }
    let done = make(&at, &tip, &name, &commit);
    sent(
        &app,
        &format!("new branch in {}/{}", at.owner, at.repo),
        done,
    )
}

fn make(at: &Branch, tip: &str, name: &str, commit: &str) -> Result<(), String> {
    if let Some(why) = changed(&pushed::ask(at)?["ref"], tip) {
        return Err(why.into());
    }
    if !has_to_be_made(name, &pushed::ask(&at.named(name))?["ref"], commit)? {
        return Ok(());
    }
    let url = format!("repos/{}/{}/git/refs", at.owner, at.repo);
    let body = json!({ "ref": format!("refs/heads/{name}"), "sha": commit });
    // This call only makes branches. One that came in between makes it fail.
    github::send(
        &["api", &url, "--method", "POST", "--input", "-", "--silent"],
        &body,
    )
}

/// Your open PR from this branch, when it is the very layer that is asked for.
fn there_already(now: &Value, commit: &str, base: &str) -> Option<u64> {
    let same = |p: &&Value| {
        p["state"] == "OPEN"
            && p["viewerDidAuthor"] == true
            && p["headRefOid"] == commit
            && p["baseRefName"] == base
    };
    pushed::prs(now).find(same)?["number"].as_u64()
}

/// Opens the PR of one layer. Nobody is asked to review it.
#[tauri::command(async)]
fn open_layer(app: AppHandle, at: Branch, new: New) -> Result<Opened, String> {
    ours(&app, &at)?;
    let done =
        pushed::ask(&at).and_then(
            |now| match there_already(&now["ref"], &new.commit, &new.base) {
                Some(number) => Ok(Opened {
                    number,
                    warning: String::new(),
                }),
                None => open(&at, &new),
            },
        );
    let what = format!("new layer in {}/{}", at.owner, at.repo);
    sent(
        &app,
        &what,
        done.as_ref().map(|_| ()).map_err(String::clone),
    )?;
    done
}

/// Why a PR cannot be a layer, or nothing.
fn not_a_layer(n: u64, now: &Value) -> Option<String> {
    if now["viewerDidAuthor"] != true || now["state"] != "OPEN" {
        return Some(format!("#{n} is not an open PR of yours"));
    }
    if now["isCrossRepository"] == true {
        return Some(format!(
            "#{n} comes from a fork, so nothing can stand on it"
        ));
    }
    (now["isInMergeQueue"] == true).then(|| format!("#{n} is in the merge queue"))
}

/// Whether the target has to be changed. It is not when it is `base` already.
fn has_to_turn(n: u64, now: &Value, commit: &str, was: &str, base: &str) -> Result<bool, String> {
    if let Some(why) = not_a_layer(n, now) {
        return Err(why);
    }
    if now["headRefOid"] != commit {
        return Err(format!(
            "#{n} has newer commits, so it was left alone. Look at the stack again."
        ));
    }
    if now["baseRefName"] == base {
        return Ok(false);
    }
    if now["stack"].is_object() {
        return Err(format!("#{n} is in a stack on GitHub already"));
    }
    if now["baseRefName"] != was {
        return Err(format!(
            "#{n} goes into {} now, so it was left alone. Look at the stack again.",
            s(&now["baseRefName"])
        ));
    }
    if now["headRefName"] == base {
        return Err(format!("#{n} cannot go into its own branch"));
    }
    Ok(true)
}

fn look(pr: &PrRef) -> Result<Value, String> {
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    Ok(github::graphql(LOOK, &vars)?["data"]["repository"]["pullRequest"].take())
}

/// Has your PR go into another branch. `commit` and `was` are its code and its target as you saw them.
#[tauri::command(async)]
fn set_target(
    app: AppHandle,
    pr: PrRef,
    commit: String,
    was: String,
    base: String,
) -> Result<(), String> {
    app::ours(&app, &pr)?;
    if !is_branch(&base) {
        return Err("This is not a branch".into());
    }
    let done = look(&pr).and_then(|now| {
        if !has_to_turn(pr.number, &now, &commit, &was, &base)? {
            return Ok(());
        }
        let url = format!("repos/{}/{}/pulls/{}", pr.owner, pr.repo, pr.number);
        github::send(
            &["api", &url, "--method", "PATCH", "--input", "-", "--silent"],
            &json!({ "base": base }),
        )
    });
    sent(&app, &format!("target of {pr}"), done)
}

/// Whether GitHub has stacks for this repository. `at` has the number 0.
#[tauri::command(async)]
fn can_join(app: AppHandle, at: PrRef) -> Result<bool, String> {
    app::ours(&app, &at)?;
    if !config(&app)?.stacks {
        return Ok(false);
    }
    let url = format!("repos/{}/{}/stacks?per_page=1", at.owner, at.repo);
    match github::gh(&["api", &url, "-H", VERSION, "--silent"]) {
        Ok(_) => Ok(true),
        Err(e) if e.contains("HTTP 404") => Ok(false),
        Err(e) => Err(e),
    }
}

/// Whether the PRs still have to be joined. `known` is the stack that the lowest one is in, from the bottom up.
fn has_to_be_joined(numbers: &[u64], known: Option<&[u64]>) -> Result<bool, String> {
    match known {
        None => Ok(true),
        Some(all) if all == numbers => Ok(false),
        Some(_) => Err("One of these PRs is in another stack on GitHub already".into()),
    }
}

/// Joins open PRs into one stack on GitHub, from the bottom up. `at` has the number 0.
#[tauri::command(async)]
fn join_stack(app: AppHandle, at: PrRef, numbers: Vec<u64>) -> Result<(), String> {
    app::ours(&app, &at)?;
    if !config(&app)?.stacks {
        return Err(OFF.into());
    }
    let what = format!("stack in {}/{}", at.owner, at.repo);
    sent(&app, &what, join(&at, &numbers))
}

fn join(at: &PrRef, numbers: &[u64]) -> Result<(), String> {
    if numbers.len() < 2 {
        return Err("A stack needs two PRs".into());
    }
    let mut known = None;
    for (i, n) in numbers.iter().enumerate() {
        let pr = PrRef {
            number: *n,
            ..at.clone()
        };
        let now = look(&pr)?;
        if let Some(why) = not_a_layer(*n, &now) {
            return Err(why);
        }
        if i == 0 && now["stack"].is_object() {
            let all = stacks::native(&pr)?;
            let all: Vec<u64> = all.iter().filter_map(|p| p["number"].as_u64()).collect();
            known = Some(all);
        }
    }
    if !has_to_be_joined(numbers, known.as_deref())? {
        return Ok(());
    }
    let url = format!("repos/{}/{}/stacks", at.owner, at.repo);
    github::send(
        &[
            "api", &url, "--method", "POST", "-H", VERSION, "--input", "-", "--silent",
        ],
        &json!({ "pull_requests": numbers }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn branch(oid: Option<&str>) -> Value {
        json!({ "target": { "oid": oid } })
    }

    #[test]
    fn a_name_that_is_taken_or_means_something_else_is_said_before_anything_is_made() {
        assert_eq!(wrong("feat/a-1", &Value::Null), "");
        assert!(wrong("feat/a-1", &branch(Some("abc"))).contains("already"));
        for bad in ["", "-f", "a b", "a..b", "a:b"] {
            assert!(wrong(bad, &Value::Null).contains("not a name"), "{bad}");
        }
    }

    #[test]
    fn a_branch_is_made_once_and_one_with_other_code_is_left_alone() {
        let made = |there: Value| has_to_be_made("feat/a-1", &there, "abc");
        assert_eq!(made(Value::Null), Ok(true));
        assert_eq!(made(branch(Some("abc"))), Ok(false));
        assert!(
            made(branch(Some("def")))
                .unwrap_err()
                .contains("left it alone")
        );
    }

    #[test]
    fn a_layer_that_was_opened_before_is_found_and_no_other_pr_is_taken_for_it() {
        let with = |change: Value| {
            let mut p = json!({ "number": 7, "state": "OPEN", "viewerDidAuthor": true, "headRefOid": "abc", "baseRefName": "main" });
            for (k, v) in change.as_object().unwrap() {
                p[k] = v.clone();
            }
            there_already(
                &json!({ "associatedPullRequests": { "nodes": [p] } }),
                "abc",
                "main",
            )
        };
        assert_eq!(with(json!({})), Some(7));
        for other in [
            json!({ "state": "CLOSED" }),
            json!({ "viewerDidAuthor": false }),
            json!({ "headRefOid": "def" }),
            json!({ "baseRefName": "release" }),
        ] {
            assert_eq!(with(other.clone()), None, "{other}");
        }
    }

    fn pr(change: Value) -> Value {
        let mut p = json!({ "viewerDidAuthor": true, "state": "OPEN", "headRefOid": "abc", "headRefName": "b",
            "baseRefName": "main", "isCrossRepository": false, "isInMergeQueue": false, "stack": null });
        for (k, v) in change.as_object().unwrap() {
            p[k] = v.clone();
        }
        p
    }

    #[test]
    fn only_your_own_pr_as_you_saw_it_gets_another_target() {
        let turn = |change: Value| has_to_turn(7, &pr(change), "abc", "main", "a");
        assert_eq!(turn(json!({})), Ok(true));
        assert_eq!(
            turn(json!({ "baseRefName": "a" })),
            Ok(false),
            "done before"
        );
        for (change, why) in [
            (
                json!({ "viewerDidAuthor": false }),
                "not an open PR of yours",
            ),
            (json!({ "state": "MERGED" }), "not an open PR of yours"),
            (json!({ "isCrossRepository": true }), "fork"),
            (json!({ "isInMergeQueue": true }), "merge queue"),
            (json!({ "headRefOid": "def" }), "newer commits"),
            (json!({ "baseRefName": "release" }), "goes into release now"),
            (json!({ "stack": { "size": 2 } }), "in a stack"),
            (json!({ "headRefName": "a" }), "its own branch"),
        ] {
            let said = turn(change.clone()).unwrap_err();
            assert!(said.contains(why), "{change}: {said}");
        }
        assert!(has_to_turn(7, &Value::Null, "abc", "main", "a").is_err());
    }

    #[test]
    fn prs_are_joined_once_and_never_taken_out_of_another_stack() {
        assert_eq!(has_to_be_joined(&[1, 2], None), Ok(true));
        assert_eq!(has_to_be_joined(&[1, 2], Some(&[1, 2])), Ok(false));
        assert!(has_to_be_joined(&[1, 2], Some(&[2, 1])).is_err());
        assert!(has_to_be_joined(&[1, 2], Some(&[1, 2, 3])).is_err());
    }
}
