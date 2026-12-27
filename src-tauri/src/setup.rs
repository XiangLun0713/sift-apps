//! What the first-run setup needs to know: whether `gh` and Claude Code are there, and whose PRs you can see.
//! It also signs in to GitHub, through `gh`, so Sift itself never holds the token.

use crate::{browser, claude, feature, github};
use serde::Serialize;
use serde_json::Value;
use std::{
    io::{BufRead, BufReader, Write},
    path::Path,
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
};
use tauri::{AppHandle, Emitter};

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Tool {
    Ready,
    Missing,
    /// Installed, but signed out.
    Out,
}

#[derive(Serialize)]
pub struct State {
    gh: Tool,
    claude: Tool,
    login: String,
    /// Your organisations first, then your own account.
    owners: Vec<String>,
    problem: String,
}

fn owners(v: &Value) -> (String, Vec<String>) {
    let me = v["login"].as_str().unwrap_or_default().to_string();
    let orgs = v["organizations"]["nodes"].as_array();
    let mut all: Vec<String> = orgs
        .into_iter()
        .flatten()
        .filter_map(|o| o["login"].as_str().map(str::to_string))
        .collect();
    all.sort_by_key(|o| o.to_lowercase());
    all.push(me.clone());
    (me, all)
}

/// `claude auth status` answers in JSON, also when you are signed out.
fn signed_in(answer: &[u8]) -> Tool {
    let v: Value = serde_json::from_slice(answer).unwrap_or_default();
    match v["loggedIn"].as_bool() {
        Some(false) => Tool::Out,
        // An older version without this command can still work, and a real problem shows on first use.
        _ => Tool::Ready,
    }
}

fn claude() -> Tool {
    let Ok(program) = claude::program() else {
        return Tool::Missing;
    };
    match Command::new(program).args(["auth", "status"]).output() {
        Ok(out) => signed_in(&out.stdout),
        Err(_) => Tool::Missing,
    }
}

pub fn look() -> State {
    let mut state = State {
        gh: Tool::Missing,
        claude: claude(),
        login: String::new(),
        owners: Vec::new(),
        problem: String::new(),
    };
    if github::program().is_err() {
        return state;
    }
    if github::gh(&["auth", "token"]).is_err() {
        state.gh = Tool::Out;
        return state;
    }
    state.gh = Tool::Ready;
    match github::graphql(
        "{viewer{login organizations(first:100){nodes{login}}}}",
        &[],
    ) {
        Ok(found) => (state.login, state.owners) = owners(&found["data"]["viewer"]),
        Err(e) if refused(&e) => state.gh = Tool::Out,
        Err(e) => state.problem = e,
    }
    state
}

/// GitHub no longer takes the stored login, for example because you withdrew it. Only signing in again helps.
fn refused(problem: &str) -> bool {
    problem.contains("(HTTP 401)")
}

feature![sign_in, stop_sign_in];

/// Where GitHub asks for the code. Fixed, so nothing `gh` prints decides what opens.
const PAGE: &str = "https://github.com/login/device";

/// The `gh` that waits for you to type the code. There is at most one.
static WAITING: Mutex<Option<Child>> = Mutex::new(None);

#[derive(Serialize)]
pub struct Code {
    code: String,
    copied: bool,
}

/// The code in a line like `! First copy your one-time code: AB12-CD34`.
fn code_in(line: &str) -> Option<&str> {
    line.split_whitespace().find(|w| {
        w.split_once('-').is_some_and(|(a, b)| {
            [a, b].iter().all(|p| {
                p.len() == 4
                    && p.bytes()
                        .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
            })
        })
    })
}

/// Reaps the `gh` with this id. None when it was stopped, or when a newer one took its place.
fn ended(id: u32) -> Option<bool> {
    let mut child = WAITING.lock().unwrap().take_if(|c| c.id() == id)?;
    Some(child.wait().is_ok_and(|s| s.success()))
}

/// Gives the code once GitHub has made one. `done` runs when you typed it, or when that failed, but not after `stop`.
fn start(
    gh: &Path,
    done: impl FnOnce(Result<(), String>) + Send + 'static,
) -> Result<String, String> {
    stop();
    // No git protocol is named, so one you chose earlier stays.
    let mut child = Command::new(gh)
        .args(["auth", "login", "--hostname", "github.com", "--web"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let id = child.id();
    let said = child.stderr.take().ok_or("gh gave no answer")?;
    *WAITING.lock().unwrap() = Some(child);
    let mut lines = BufReader::new(said).lines().map_while(Result::ok);
    let mut last = String::new();
    for line in lines.by_ref() {
        if let Some(code) = code_in(&line) {
            let code = code.to_string();
            thread::spawn(move || {
                let last = lines.filter(|l| !l.trim().is_empty()).last();
                match ended(id) {
                    Some(true) => done(Ok(())),
                    Some(false) => done(Err(last.unwrap_or("gh stopped".into()))),
                    None => {}
                }
            });
            return Ok(code);
        }
        if !line.trim().is_empty() {
            last = line;
        }
    }
    ended(id);
    Err(if last.is_empty() {
        "gh gave no code".into()
    } else {
        last
    })
}

fn stop() {
    let child = WAITING.lock().unwrap().take();
    if let Some(mut child) = child {
        let _ = child.kill();
        let _ = child.wait();
    }
}

fn copy(text: &str) -> std::io::Result<bool> {
    let mut to = Command::new("/usr/bin/pbcopy")
        .stdin(Stdio::piped())
        .spawn()?;
    if let Some(mut input) = to.stdin.take() {
        input.write_all(text.as_bytes())?;
    }
    Ok(to.wait()?.success())
}

/// Opens GitHub's page for the code. The event `signed-in` follows, with what went wrong or nothing.
#[tauri::command(async)]
fn sign_in(app: AppHandle) -> Result<Code, String> {
    let teller = app.clone();
    let code = start(&github::program()?, move |done| {
        let _ = teller.emit("signed-in", done.err());
    })?;
    let copied = copy(&code).unwrap_or(false);
    // The screen has a link to the page too, for when this fails.
    let _ = browser::open(&app, PAGE);
    Ok(Code { code, copied })
}

#[tauri::command(async)]
fn stop_sign_in() {
    stop();
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn your_own_account_comes_last() {
        let v = json!({ "login": "lee", "organizations": { "nodes": [{ "login": "Zoo" }, { "login": "acme" }] } });
        assert_eq!(
            owners(&v),
            (
                "lee".into(),
                vec!["acme".into(), "Zoo".into(), "lee".into()]
            )
        );
    }

    #[test]
    fn only_a_clear_no_counts_as_signed_out() {
        assert_eq!(signed_in(br#"{"loggedIn":false}"#), Tool::Out);
        assert_eq!(signed_in(br#"{"loggedIn":true}"#), Tool::Ready);
        assert_eq!(signed_in(b"unknown command"), Tool::Ready);
    }

    #[test]
    fn a_login_github_refuses_counts_as_signed_out() {
        assert!(refused("gh: Bad credentials (HTTP 401)"));
        assert!(!refused("gh: Something went wrong (HTTP 502)"));
        assert!(!refused("error connecting to api.github.com"));
    }

    #[test]
    fn only_a_code_is_taken_for_a_code() {
        let line = "! First copy your one-time code: AB12-CD34";
        assert_eq!(code_in(line), Some("AB12-CD34"));
        assert_eq!(code_in("! one-time code: ab12-cd34"), None);
        assert_eq!(
            code_in("Open this URL: https://github.com/login/device"),
            None
        );
    }

    /// Stands in for `gh`. In one test, because there is one sign-in at a time.
    #[test]
    fn signing_in_gives_the_code_first_and_the_end_later() {
        use std::{fs, os::unix::fs::PermissionsExt, sync::mpsc, time::Duration};
        let folder = std::env::temp_dir().join(format!("sift-sign-in-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let gh = |name: &str, then: &str| {
            let file = folder.join(name);
            fs::write(&file, format!("#!/bin/sh\n{then}\n")).unwrap();
            fs::set_permissions(&file, fs::Permissions::from_mode(0o755)).unwrap();
            file
        };
        let code = "echo '! First copy your one-time code: AB12-CD34' >&2";
        let (tell, told) = mpsc::channel();
        let run = |file: &Path| {
            let tell = tell.clone();
            start(file, move |done| tell.send(done).unwrap())
        };
        let soon = Duration::from_secs(10);

        let good = gh(
            "good",
            &format!("[ \"$*\" = 'auth login --hostname github.com --web' ] || exit 1\n{code}"),
        );
        assert_eq!(run(&good).as_deref(), Ok("AB12-CD34"));
        assert_eq!(told.recv_timeout(soon), Ok(Ok(())));

        let late = gh(
            "late",
            &format!("{code}\necho 'the code has expired' >&2\nexit 1"),
        );
        assert_eq!(run(&late).as_deref(), Ok("AB12-CD34"));
        assert_eq!(
            told.recv_timeout(soon),
            Ok(Err("the code has expired".into()))
        );

        let offline = gh("offline", "echo 'error connecting' >&2\nexit 1");
        assert_eq!(run(&offline), Err("error connecting".into()));

        // A stopped one says nothing, also when the next one is already waiting.
        let slow = gh("slow", &format!("{code}\nexec sleep 30"));
        assert_eq!(run(&slow).as_deref(), Ok("AB12-CD34"));
        assert_eq!(run(&good).as_deref(), Ok("AB12-CD34"));
        assert_eq!(told.recv_timeout(soon), Ok(Ok(())));
        assert_eq!(run(&slow).as_deref(), Ok("AB12-CD34"));
        stop();
        assert!(told.recv_timeout(Duration::from_millis(300)).is_err());
        assert!(WAITING.lock().unwrap().is_none());
        fs::remove_dir_all(&folder).unwrap();
    }
}
