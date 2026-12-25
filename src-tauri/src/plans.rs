//! Ask before the code: three lines in a GitHub issue. Whoever it is assigned to answers with a comment.

use crate::{
    app::{config, ours, sent},
    config::Config,
    feature, github,
    open::Repo,
    pr::PrRef,
    threads,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::thread;
use tauri::AppHandle;

feature![plans, plan_repos, ask_plan, answer_plan, take_back_plan];

/// The last question of a plan. GitHub finds plans by it, and the interface looks for all three.
const MARK: &str = "\"Is there a simpler way?\" in:body";
const ISSUE: &str = "fragment F on Issue{repository{name owner{login}} number title body state createdAt author{login} comments(last:50){nodes{author{__typename login} body isMinimized}}}";
const LOOK: &str = "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){issue(number:$n){state body viewerDidAuthor}}}";

#[derive(Debug, Serialize)]
struct Lists {
    asked: Vec<Value>,
    mine: Vec<Value>,
}

/// The search can be a little behind, so what was closed a moment ago is left out here.
fn open_ones(config: &Config, found: Vec<Value>) -> Vec<Value> {
    let ours = |i: &Value| {
        let owner = i["repository"]["owner"]["login"].as_str();
        config.has(owner.unwrap_or_default())
    };
    (found.into_iter())
        .filter(|i| i["state"] == "OPEN" && ours(i))
        .collect()
}

/// The open plans that wait for your answer, and your own.
#[tauri::command(async)]
fn plans(app: AppHandle) -> Result<Lists, String> {
    let config = config(&app)?;
    let base = format!("is:issue is:open archived:false {} {MARK}", config.scope());
    let find = |who: &str| github::search(&format!("{base} {who}"), ISSUE).map(|(_, all)| all);
    let (asked, mine) = thread::scope(|t| {
        let asked = t.spawn(|| find("assignee:@me -author:@me"));
        (asked.join().unwrap(), find("author:@me"))
    });
    Ok(Lists {
        asked: open_ones(&config, asked?),
        mine: open_ones(&config, mine?),
    })
}

/// Where you can push and issues are on, the one with the latest push first.
#[tauri::command(async)]
fn plan_repos(app: AppHandle) -> Result<Vec<Repo>, String> {
    let mut all = crate::open::repos(&config(&app)?)?;
    all.retain(|r| r.issues);
    Ok(all)
}

#[derive(Deserialize)]
struct Plan {
    title: String,
    body: String,
    people: Vec<String>,
}

#[derive(Debug, PartialEq, Serialize)]
struct Asked {
    number: u64,
    /// The plan is there, but not everyone you chose was asked.
    warning: String,
}

fn payload(plan: &Plan) -> Result<Value, String> {
    if plan.title.trim().is_empty() || plan.body.trim().is_empty() {
        return Err("A plan needs a title and its three lines".into());
    }
    Ok(json!({ "title": plan.title.trim(), "body": plan.body, "assignees": plan.people }))
}

/// GitHub leaves out whoever cannot be assigned and does not say so.
fn asked(made: &Value, people: &[String]) -> Result<Asked, String> {
    let number = made["number"]
        .as_u64()
        .ok_or("GitHub did not say which issue it made")?;
    let there: Vec<&str> = (made["assignees"].as_array().into_iter().flatten())
        .filter_map(|a| a["login"].as_str())
        .collect();
    let missing: Vec<&str> = (people.iter().map(String::as_str))
        .filter(|p| !there.iter().any(|t| t.eq_ignore_ascii_case(p)))
        .collect();
    let warning = match missing.as_slice() {
        [] => String::new(),
        who => format!(
            "#{number} is there, but GitHub did not ask {}.",
            who.join(", ")
        ),
    };
    Ok(Asked { number, warning })
}

/// `at` has the number 0, because the issue is new.
#[tauri::command(async)]
fn ask_plan(app: AppHandle, at: PrRef, plan: Plan) -> Result<Asked, String> {
    ours(&app, &at)?;
    let done = payload(&plan).and_then(|body| {
        let url = format!("repos/{}/{}/issues", at.owner, at.repo);
        let said = github::answer(&["api", &url, "--method", "POST", "--input", "-"], &body)?;
        asked(
            &serde_json::from_str(&said).map_err(|e| e.to_string())?,
            &plan.people,
        )
    });
    let what = format!("plan in {}/{}", at.owner, at.repo);
    sent(
        &app,
        &what,
        done.as_ref().map(|_| ()).map_err(String::clone),
    )?;
    done
}

fn look(at: &PrRef) -> Result<Value, String> {
    let n = at.number.to_string();
    let vars = [("o", &*at.owner), ("r", &*at.repo), ("n", &*n)];
    Ok(github::graphql(LOOK, &vars)?["data"]["repository"]["issue"].take())
}

/// Why it can no longer be answered. `read` is the text that was on screen.
fn changed(now: &Value, read: &str) -> Option<&'static str> {
    if now["state"] != "OPEN" {
        return Some("The plan is closed, so nothing was posted.");
    }
    (now["body"] != read)
        .then_some("The plan was changed, so nothing was posted. Read it and answer again.")
}

#[tauri::command(async)]
fn answer_plan(app: AppHandle, at: PrRef, read: String, text: String) -> Result<(), String> {
    ours(&app, &at)?;
    let done = look(&at).and_then(|now| match changed(&now, &read) {
        Some(why) => Err(why.into()),
        None => threads::say(&at, &text, &[]).map(|_| ()),
    });
    sent(
        &app,
        &format!("answer in {}/{}#{}", at.owner, at.repo, at.number),
        done,
    )
}

/// Only your own, and never a PR, which has the same kind of number.
fn may_close(now: &Value) -> Result<(), String> {
    if now["viewerDidAuthor"] != true {
        return Err("This is not your plan".into());
    }
    if now["state"] != "OPEN" {
        return Err("The plan is closed already".into());
    }
    Ok(())
}

#[tauri::command(async)]
fn take_back_plan(app: AppHandle, at: PrRef) -> Result<(), String> {
    ours(&app, &at)?;
    let done = look(&at).and_then(|now| may_close(&now)).and_then(|()| {
        let url = format!("repos/{}/{}/issues/{}", at.owner, at.repo, at.number);
        github::send(
            &["api", &url, "--method", "PATCH", "--input", "-", "--silent"],
            &json!({ "state": "closed", "state_reason": "not_planned" }),
        )
    });
    sent(
        &app,
        &format!("closing {}/{}#{}", at.owner, at.repo, at.number),
        done,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_plan_goes_out_with_its_lines_and_names_who_github_left_out() {
        let plan = |title: &str, body: &str| Plan {
            title: title.into(),
            body: body.into(),
            people: vec!["kim".into(), "lee".into()],
        };
        assert_eq!(
            payload(&plan(" Two addresses ", "Why")).unwrap(),
            json!({ "title": "Two addresses", "body": "Why", "assignees": ["kim", "lee"] })
        );
        assert!(payload(&plan(" ", "Why")).is_err());
        assert!(payload(&plan("Two", " ")).is_err());

        let people = plan("a", "b").people;
        let made = |who: Value| json!({ "number": 7, "assignees": who });
        let all = made(json!([{ "login": "Kim" }, { "login": "lee" }]));
        assert_eq!(asked(&all, &people).unwrap().warning, "");
        let one = made(json!([{ "login": "kim" }]));
        assert!(asked(&one, &people).unwrap().warning.contains("ask lee"));
    }

    #[test]
    fn only_the_text_you_read_is_answered_and_only_while_it_is_open() {
        let now = |state: &str| json!({ "state": state, "body": "Why" });
        assert_eq!(changed(&now("OPEN"), "Why"), None);
        assert!(changed(&now("OPEN"), "Why not").is_some());
        assert!(changed(&now("CLOSED"), "Why").is_some());
        assert!(changed(&Value::Null, "Why").is_some());
    }

    #[test]
    fn only_your_own_open_plan_is_closed() {
        let now = |state: &str, own: bool| json!({ "state": state, "viewerDidAuthor": own });
        assert!(may_close(&now("OPEN", true)).is_ok());
        assert!(may_close(&now("OPEN", false)).is_err());
        assert!(may_close(&now("CLOSED", true)).is_err());
        assert!(may_close(&Value::Null).is_err());
    }
}
