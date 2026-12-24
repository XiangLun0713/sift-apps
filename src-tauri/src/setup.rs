//! What the first-run setup needs to know: whether `gh` and Claude Code are there, and whose PRs you can see.

use crate::{claude, github};
use serde::Serialize;
use serde_json::Value;
use std::process::Command;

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
        Err(e) => state.problem = e,
    }
    state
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
}
