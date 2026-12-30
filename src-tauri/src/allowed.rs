//! What keeps a repository that you did not allow out, whichever way it comes: in what the window asks for, and in what
//! was stored while it was still allowed.

use crate::{
    app::{NOT_ALLOWED, config},
    config::Config,
    pr::PrRef,
};
use serde_json::{Value, json};
use tauri::{AppHandle, ipc::InvokeBody};

/// The PR or branch a value stands for: as Sift names it, as GitHub gives it, or as something about a PR.
fn named(v: &Value) -> Option<PrRef> {
    if v["repository"].is_object() {
        return Some(PrRef::of(v));
    }
    if let (Some(owner), Some(repo)) = (v["owner"].as_str(), v["repo"].as_str()) {
        return Some(PrRef {
            owner: owner.into(),
            repo: repo.into(),
            number: 0,
        });
    }
    v.get("pr").filter(|p| p.is_object()).and_then(named)
}

/// Whether a command names a repository you did not allow, in any of its arguments or in a list.
fn names_another(config: &Config, args: &Value) -> bool {
    (args.as_object().into_iter().flat_map(|a| a.values()))
        .flat_map(|v| v.as_array().map_or(std::slice::from_ref(v), Vec::as_slice))
        .filter_map(named)
        .any(|pr| !config.has(&pr.owner, &pr.repo))
}

fn names_any(args: &Value) -> bool {
    names_another(&Config::default(), args)
}

/// Looked at before any command runs. Each command that takes a PR asks for itself as well.
pub fn refusal(app: &AppHandle, body: &InvokeBody) -> Option<String> {
    let InvokeBody::Json(args) = body else {
        return None;
    };
    // Most commands name none, and then the settings need not be read.
    if !names_any(args) {
        return None;
    }
    match config(app) {
        Ok(c) => names_another(&c, args).then(|| NOT_ALLOWED.into()),
        Err(e) => Some(e),
    }
}

/// The queue without the PRs of repositories that you took off your list since it was stored.
pub fn only(config: &Config, mut queue: Value) -> Value {
    let mut out = false;
    for list in ["asked", "mine", "agents"] {
        if let Some(prs) = queue[list].as_array_mut() {
            let before = prs.len();
            prs.retain(|raw| {
                let pr = PrRef::of(raw);
                config.has(&pr.owner, &pr.repo)
            });
            out |= prs.len() < before;
        }
    }
    // These lines do not say which repository they are about.
    if out {
        queue["failed"] = json!([]);
    }
    queue
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::names;

    /// Commands with a PR as Sift names it.
    const PR: &[&str] = &[
        "stop_following",
        "revert",
        "stack_layers",
        "link_place",
        "run_plugin",
        "checks",
        "check_log",
        "rerun",
        "commits",
        "copies",
        "commit_files",
        "viewed",
        "set_viewed",
        "save_draft",
        "mark",
        "who_uses",
        "one",
        "description",
        "known_description",
        "review",
        "reply",
        "resolve",
        "talk",
        "say",
        "react",
        "apply_suggestion",
        "past_files",
        "edit_now",
        "edit_find",
        "edit_save",
        "behind",
        "update_branch",
        "merge_plan",
        "merge",
        "set_draft",
        "set_open",
        "hand_off",
        "decided",
        "stand_terminal",
        "type_in_terminal",
        "set_truer",
        "set_target",
    ];
    /// With one as GitHub gives it.
    const RAW: &[&str] = &[
        "write_words",
        "stack_files",
        "brief",
        "second_read",
        "left",
        "draft_review",
        "recheck",
        "stop_draft",
        "get_code",
        "files",
        "files_at",
        "file_text",
        "questions",
        "weigh",
    ];
    /// With a place, which can be a branch or an issue.
    const AT: &[&str] = &[
        "look_at_branch",
        "open_pull_request",
        "ask_plan",
        "answer_plan",
        "take_back_plan",
        "check_names",
        "make_branch",
        "open_layer",
        "can_join",
        "join_stack",
    ];
    /// With a list.
    const LISTS: &[&str] = &["guesses", "run_plugin_on_all"];
    /// These name no PR. What they give comes from `config.has`, or is about no PR at all.
    const NONE: &[&str] = &[
        "pushed_branches",
        "merged_prs",
        "takes_links",
        "take_links",
        "set_pet",
        "pet_now",
        "pet_pointer",
        "pet_ground",
        "pet_takes",
        "ask_pet",
        "plans",
        "plan_repos",
        "set_waiting",
        "draw_menus",
        "pop_menu",
        "set_reviewing",
        "close_window",
        "clashes",
        "puzzles",
        "market",
        "market_picture",
        "may_send",
        "look_over",
        "send_in",
        "plugins",
        "save_plugin",
        "bring_back_plugin",
        "remove_plugin",
        "open_plugins",
        "your_repos",
        "known_repos",
        "look_up_repo",
        "updates",
        "choose_updates",
        "look_for_update",
        "restart_to_update",
        "back_a_version",
        "came_up",
        "sign_in",
        "stop_sign_in",
        "stack_brief",
        "drafts",
        "bring_drafts",
        "learn",
        "learn_from_past",
        "open_tone",
        "status",
        "settings",
        "save_settings",
        "setup_state",
        "check_now",
        "can_hear",
        "browse",
        "test_alert",
        "set_at_login",
        "find_filters",
        "queue",
        "find_prs",
        "people",
        "past_prs",
        "taste_page",
        "save_taste",
        "suggest_taste",
        "scars_page",
        "asked_and_given",
        "doors",
        "save_door",
        "remove_door",
        "suggestions",
        "decide_suggestion",
        "permissions",
        "answer_permission",
        "go_to_terminal",
        "terminal_hear",
        "terminal_look",
        "terminal_start",
        "terminal_write",
        "terminal_size",
        "terminal_took",
        "terminal_branch",
        "terminal_end",
        "terminal_pass",
        "weighed",
        "wants_solid",
        "dock_icon",
        "who_does_what",
        "check_sift",
        "crashes",
        "crashes_told",
        "stands_at",
        "page_crashed",
    ];

    fn args(command: &str, repo: &str) -> Value {
        let pr = json!({ "owner": "acme", "repo": repo, "number": 1 });
        let raw =
            json!({ "repository": { "name": repo, "owner": { "login": "acme" } }, "number": 1 });
        match command {
            c if PR.contains(&c) => json!({ "pr": pr, "text": "" }),
            c if RAW.contains(&c) => json!({ "pr": raw, "oid": "abc" }),
            c if AT.contains(&c) => json!({ "at": pr }),
            _ => json!({ "prs": [{ "pr": pr, "commit": "abc" }] }),
        }
    }

    #[test]
    fn every_command_that_takes_a_pr_refuses_a_repository_you_did_not_allow() {
        let only_app = Config {
            owners: vec!["acme".into()],
            repos: Some(vec!["acme/app".into()]),
            ..Config::default()
        };
        let take: Vec<&str> = [PR, RAW, AT, LISTS].concat();
        for command in &take {
            assert!(
                names_another(&only_app, &args(command, "secret")),
                "{command}"
            );
            assert!(
                !names_another(&only_app, &args(command, "App")),
                "{command}"
            );
            // Before you were asked, your owners count.
            let before = Config {
                repos: None,
                ..only_app.clone()
            };
            assert!(
                !names_another(&before, &args(command, "secret")),
                "{command}"
            );
        }
        // A new command has to be put in one of the lists above.
        let mut sorted = [take, NONE.to_vec()].concat();
        let mut all = names();
        sorted.sort_unstable();
        all.sort_unstable();
        assert_eq!(sorted, all);
    }

    #[test]
    fn a_command_without_a_pr_needs_no_settings() {
        for args in [
            json!({ "url": "https://example.com" }),
            json!({ "next": { "owners": ["acme"], "repos": ["acme/app"] } }),
            json!({ "name": "Codex", "owners": ["acme"] }),
            json!({ "pr": null }),
            json!({}),
            Value::Null,
        ] {
            assert!(!names_any(&args), "{args}");
        }
    }
}
