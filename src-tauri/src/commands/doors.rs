//! The AIs you let in, and what they suggested. Keeping a suggestion only marks it here: the window puts it in your draft.

use crate::{
    app::{config, log},
    config::Config,
    feature,
    pr::repository_in,
    store::{Door, Permission, Store, Suggestion},
};
use serde::Serialize;
use tauri::{AppHandle, State};

feature![
    doors,
    save_door,
    remove_door,
    suggestions,
    decide_suggestion,
    permissions,
    answer_permission
];

/// `program` is what an AI session has to start, with its own key behind it.
#[derive(Serialize)]
struct Doors {
    program: String,
    all: Vec<Door>,
}

#[tauri::command(async)]
fn doors(store: State<'_, Store>) -> Result<Doors, String> {
    let program = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(Doors {
        program: program.to_string_lossy().into(),
        all: store.doors()?,
    })
}

/// The name is shown in the list and stands in no command, so it only has to be readable.
fn named(name: &str) -> Result<String, String> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    let fits = |c: char| c.is_alphanumeric() || " -_.".contains(c);
    if name.is_empty() || name.chars().count() > 40 || !name.chars().all(fits) {
        return Err("Use up to 40 letters, digits, spaces, dots and dashes for the name".into());
    }
    Ok(name)
}

/// Letting an AI in for an owner that Sift itself may not look at would mean nothing, and looks as if it did.
fn chosen(c: &Config, owners: Vec<String>) -> Result<Vec<String>, String> {
    match owners.iter().find(|o| !c.names_owner(o)) {
        Some(o) => Err(format!("{o} is not among the organisations in Settings")),
        None => Ok(owners),
    }
}

#[tauri::command(async)]
fn save_door(
    app: AppHandle,
    store: State<'_, Store>,
    name: String,
    owners: Vec<String>,
    code: bool,
) -> Result<(), String> {
    let (name, owners) = (named(&name)?, chosen(&config(&app)?, owners)?);
    store.save_door(&name, &owners, code)?;
    log(
        &app,
        &format!("AI session {name}: {} owners, code {code}", owners.len()),
    );
    Ok(())
}

#[tauri::command(async)]
fn remove_door(app: AppHandle, store: State<'_, Store>, name: String) -> Result<(), String> {
    store.remove_door(&name)?;
    log(&app, &format!("AI session {name} removed"));
    Ok(())
}

/// What an AI said while it was let in goes out of sight as soon as it is not.
fn still_let_in(c: &Config, doors: &[Door], all: Vec<Suggestion>) -> Vec<Suggestion> {
    let may = |s: &Suggestion| {
        let (owner, name) = repository_in(&s.pr).unwrap_or_default();
        let door = doors.iter().find(|d| d.name.eq_ignore_ascii_case(&s.door));
        c.has(owner, name)
            && door.is_some_and(|d| d.owners.iter().any(|o| o.eq_ignore_ascii_case(owner)))
    };
    all.into_iter().filter(may).collect()
}

#[tauri::command(async)]
fn suggestions(app: AppHandle, store: State<'_, Store>) -> Result<Vec<Suggestion>, String> {
    Ok(still_let_in(
        &config(&app)?,
        &store.doors()?,
        store.suggestions()?,
    ))
}

#[tauri::command(async)]
fn decide_suggestion(store: State<'_, Store>, id: i64, keep: bool) -> Result<bool, String> {
    store.decide(id, keep)
}

/// A question is about no PR, so it counts while its AI is let in for any owner of yours.
fn still_asking(c: &Config, doors: &[Door], all: Vec<Permission>) -> Vec<Permission> {
    let on = |q: &Permission| {
        let door = doors.iter().find(|d| d.name.eq_ignore_ascii_case(&q.door));
        door.is_some_and(|d| d.owners.iter().any(|o| c.names_owner(o)))
    };
    all.into_iter().filter(on).collect()
}

#[tauri::command(async)]
fn permissions(app: AppHandle, store: State<'_, Store>) -> Result<Vec<Permission>, String> {
    Ok(still_asking(
        &config(&app)?,
        &store.doors()?,
        store.permissions()?,
    ))
}

/// Sift does nothing with the answer but pass it on.
#[tauri::command(async)]
fn answer_permission(store: State<'_, Store>, id: i64, yes: bool) -> Result<bool, String> {
    store.answer(id, yes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Comment;

    fn owners(all: &[&str]) -> Vec<String> {
        all.iter().map(|o| o.to_string()).collect()
    }
    fn config(all: &[&str]) -> Config {
        Config {
            owners: owners(all),
            ..Config::default()
        }
    }

    #[test]
    fn a_name_is_readable_and_an_owner_is_one_of_yours() {
        assert_eq!(named("  My  own-AI 2.0 "), Ok("My own-AI 2.0".into()));
        for bad in ["", "  ", "a\"b", "$(id)", &"a".repeat(41)] {
            assert!(named(bad).is_err(), "{bad}");
        }
        assert!(chosen(&config(&["acme"]), owners(&["ACME"])).is_ok());
        assert!(chosen(&config(&["acme"]), owners(&["acme", "globex"])).is_err());
    }

    #[test]
    fn turning_an_ai_off_hides_what_it_said() {
        let s = Store::memory();
        let all = |c: &Config| {
            let shown = still_let_in(c, &s.doors().unwrap(), s.suggestions().unwrap());
            shown.into_iter().map(|x| x.pr).collect::<Vec<_>>()
        };
        s.save_door("Codex", &owners(&["acme", "globex"]), false)
            .unwrap();
        for pr in ["acme/web#1", "globex/web#1"] {
            let c = Comment {
                path: "a.ts".into(),
                line: 1,
                quote: "retry()".into(),
                text: "Why?".into(),
                why: String::new(),
            };
            s.suggest("Codex", pr, "one", &c).unwrap();
        }
        let both = config(&["acme", "globex"]);
        assert_eq!(all(&both), ["acme/web#1", "globex/web#1"]);
        assert_eq!(all(&config(&["globex"])), ["globex/web#1"]);
        s.save_door("Codex", &owners(&["acme"]), false).unwrap();
        assert_eq!(all(&both), ["acme/web#1"]);
        s.save_door("Codex", &[], false).unwrap();
        assert!(all(&both).is_empty());

        s.raise("Codex", "Install a package", "", "It pads")
            .unwrap();
        let asking =
            |c: &Config| still_asking(c, &s.doors().unwrap(), s.permissions().unwrap()).len();
        assert_eq!(asking(&both), 0);
        s.save_door("Codex", &owners(&["acme"]), false).unwrap();
        assert_eq!((asking(&both), asking(&config(&["globex"]))), (1, 0));
    }
}
