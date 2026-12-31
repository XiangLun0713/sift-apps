//! The lists, and what is known of each PR in them.

use crate::{
    ai, allowed,
    app::{config, ours},
    claude,
    config::Config,
    feature, find, github,
    pr::PrRef,
    store::Store,
};
use serde::{Deserialize, Serialize, de::IgnoredAny};
use serde_json::{Value, json};
use tauri::{AppHandle, State, ipc::Response};

feature![
    queue,
    one,
    find_prs,
    people,
    description,
    known_description,
    files,
    files_at,
    file_text
];

/// The last queue GitHub gave, so the window is never empty while a check runs.
#[tauri::command(async)]
fn queue(app: AppHandle, store: State<'_, Store>) -> Result<Response, String> {
    Ok(Response::new(known(&store, &config(&app)?)))
}

/// What names a PR and its code. The rest of the queue goes to the interface as it is stored.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Named {
    repository: Value,
    number: u64,
    head_ref_oid: String,
    /// Not there in a list that an older Sift stored.
    #[serde(skip_serializing_if = "Option::is_none")]
    base_ref_name: Option<String>,
}
#[derive(Default, Deserialize)]
#[serde(default)]
struct Lists {
    asked: Vec<Named>,
    mine: Vec<Named>,
    agents: Vec<Named>,
}

/// Puts the answer together from the stored texts, because taking them apart and writing them again took most
/// of the time. Each is still checked, so a broken one is left out and cannot spoil the others.
fn known(store: &Store, config: &Config) -> String {
    let stored = store.get("queue").and_then(|text| {
        let lists: Lists = serde_json::from_str(&text).ok()?;
        let all = (lists.asked.iter()).chain(&lists.mine).chain(&lists.agents);
        if all
            .map(|pr| PrRef::of(&json!(pr)))
            .all(|p| config.has(&p.owner, &p.repo))
        {
            return Some((text, lists));
        }
        // Stored before you changed your list.
        let text = allowed::only(config, serde_json::from_str(&text).ok()?).to_string();
        let lists = serde_json::from_str(&text).ok()?;
        Some((text, lists))
    });
    let (queue, lists) = stored.unwrap_or_else(|| ("null".into(), Lists::default()));
    let by = json!(ai::reader());
    let (mut briefs, mut checks) = (Vec::new(), Vec::new());
    for pr in (lists.asked.iter()).chain(&lists.mine).chain(&lists.agents) {
        let pr = json!(pr);
        let Some(code) = github::known_code(store, &pr) else {
            continue;
        };
        let name = json!(claude::name(&pr));
        let entry = |key: String| {
            let text = store.get(&key)?;
            serde_json::from_str::<IgnoredAny>(&text).ok()?;
            Some(format!("{name}:{text}"))
        };
        briefs.extend(entry(claude::brief_key(&pr, &code)));
        checks.extend(entry(claude::check_key(&pr, &code)));
    }
    let (briefs, checks) = (briefs.join(","), checks.join(","));
    format!(r#"{{"queue":{queue},"by":{by},"briefs":{{{briefs}}},"checks":{{{checks}}}}}"#)
}

#[tauri::command(async)]
fn one(app: AppHandle, pr: PrRef) -> Result<Value, String> {
    ours(&app, &pr)?;
    github::one(&pr)
}

#[tauri::command(async)]
fn find_prs(
    app: AppHandle,
    store: State<'_, Store>,
    text: String,
) -> Result<Vec<find::Found>, String> {
    find::find(&store, &config(&app)?, &text)
}

#[tauri::command(async)]
fn people(app: AppHandle, store: State<'_, Store>) -> Result<Vec<find::Person>, String> {
    Ok(find::people(&store, &config(&app)?.owners_by_name()))
}

#[tauri::command(async)]
fn description(app: AppHandle, store: State<'_, Store>, pr: PrRef) -> Result<String, String> {
    ours(&app, &pr)?;
    github::description(&store, &pr)
}

#[tauri::command(async)]
fn known_description(
    app: AppHandle,
    store: State<'_, Store>,
    pr: PrRef,
) -> Result<Option<String>, String> {
    ours(&app, &pr)?;
    Ok(github::known_description(&store, &pr))
}

/// The files are JSON already. As a `String` they would be written and read as text once more.
#[tauri::command(async)]
fn files(app: AppHandle, store: State<'_, Store>, pr: Value) -> Result<Response, String> {
    ours(&app, &PrRef::of(&pr))?;
    github::files(&store, &pr).map(Response::new)
}

#[tauri::command(async)]
fn files_at(
    app: AppHandle,
    store: State<'_, Store>,
    pr: Value,
    oid: String,
) -> Result<Response, String> {
    ours(&app, &PrRef::of(&pr))?;
    github::files_at(&store, &pr, &oid).map(Response::new)
}

#[tauri::command(async)]
fn file_text(app: AppHandle, pr: Value, path: String) -> Result<String, String> {
    ours(&app, &PrRef::of(&pr))?;
    github::file_text(&pr, &path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn acme() -> Config {
        Config {
            owners: vec!["acme".into()],
            ..Config::default()
        }
    }

    fn pr(number: u64) -> Value {
        json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": number,
            "headRefOid": "one", "title": "“Quotes” and \\" })
    }

    #[test]
    fn the_list_comes_with_what_claude_said_and_reads_no_diff_twice() {
        let s = Store::memory();
        let queue =
            json!({ "me": "robin", "asked": [pr(1), pr(2)], "mine": [pr(3)], "failed": [] });
        s.put("queue", &queue.to_string()).unwrap();
        s.put("files:acme/web#1@one", "[1]").unwrap();
        s.put("files:acme/web#3@one", "[3]").unwrap();
        s.put(&claude::key(&pr(1), "[1]"), r#"{"said":1}"#).unwrap();
        s.put(&claude::key(&pr(3), "[3]"), "{ broken").unwrap();
        let check = claude::check_key(&pr(3), &claude::hash(&["[3]"]));
        s.put(&check, r#"{"said":3}"#).unwrap();
        let want = json!({ "queue": queue, "by": "claude", "briefs": { "acme/web#1": { "said": 1 } },
            "checks": { "acme/web#3": { "said": 3 } } });
        let read = || serde_json::from_str::<Value>(&known(&s, &acme())).unwrap();
        assert_eq!(read(), want);
        // From now on the hash is enough.
        s.put("files:acme/web#1@one", "not looked at").unwrap();
        assert_eq!(read(), want);
    }

    #[test]
    fn what_claude_said_waits_for_the_files_of_a_new_target() {
        let s = Store::memory();
        let mut now = pr(1);
        now["baseRefName"] = "main".into();
        s.put("queue", &json!({ "asked": [now] }).to_string())
            .unwrap();
        s.put("files:acme/web#1@one", "[1]").unwrap();
        s.put(&claude::key(&now, "[1]"), r#"{"said":1}"#).unwrap();
        let briefs = |base: &str| {
            s.put("into:acme/web#1@one", base).unwrap();
            serde_json::from_str::<Value>(&known(&s, &acme())).unwrap()["briefs"].clone()
        };
        assert_eq!(briefs("main"), json!({ "acme/web#1": { "said": 1 } }));
        assert_eq!(briefs("side"), json!({}));
    }

    #[test]
    fn a_stored_list_never_shows_what_you_took_off_your_list() {
        let s = Store::memory();
        let mut secret = pr(9);
        secret["repository"]["name"] = "secret".into();
        let queue = json!({ "me": "robin", "asked": [pr(1), secret], "mine": [secret],
            "agents": [], "failed": ["#9: gone"] });
        s.put("queue", &queue.to_string()).unwrap();
        s.put("files:acme/secret#9@one", "[9]").unwrap();
        s.put(&claude::key(&secret, "[9]"), r#"{"said":9}"#)
            .unwrap();
        let only = Config {
            repos: Some(vec!["acme/web".into()]),
            ..Config::default()
        };
        let shown: Value = serde_json::from_str(&known(&s, &only)).unwrap();
        assert_eq!(shown["queue"]["asked"], json!([pr(1)]));
        assert_eq!(shown["queue"]["mine"], json!([]));
        assert!(!shown.to_string().contains("secret") && !shown.to_string().contains("#9"));
        // Nothing is lost: it is there again as soon as you allow it.
        assert!(known(&s, &acme()).contains("secret"));
    }

    #[test]
    fn without_a_queue_the_answer_is_empty() {
        let s = Store::memory();
        let empty = r#"{"queue":null,"by":"claude","briefs":{},"checks":{}}"#;
        assert_eq!(known(&s, &acme()), empty);
        s.put("queue", "{ broken").unwrap();
        assert_eq!(known(&s, &acme()), empty);
    }
}
