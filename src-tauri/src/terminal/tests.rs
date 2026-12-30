use super::*;
use crate::{links::Link, who::may_use};
use now::Whose;
use serde_json::json;
use std::fs;
use tauri::ipc::Channel;

fn pr(number: u64) -> PrRef {
    PrRef {
        owner: "Acme".into(),
        repo: "Web".into(),
        number,
    }
}

fn place(folder: &str, branch: &str) -> Place {
    Place {
        folder: folder.into(),
        branch: branch.into(),
    }
}

fn now(found: Option<Result<Found, String>>) -> Now {
    Now {
        here: Some(Here {
            n: 3,
            pr: pr(7),
            about: About {
                branch: "feat/a".into(),
                author: Some("kim".into()),
                known: true,
                commit: String::new(),
                here: true,
            },
            found,
        }),
        ..Now::default()
    }
}

#[test]
fn a_shell_starts_only_in_the_folder_found_for_the_pr_on_screen() {
    let yours = place("/code/web", "main");
    let own = place("/code/web/.claude/worktrees/pr-7", "feat/a");
    let both = now(Some(Ok(Found {
        yours: yours.clone(),
        on_it: false,
        own: Some(own.clone()),
    })));
    let whose = |author: Option<&str>, known: bool| Whose {
        author: author.map(Into::into),
        known,
    };
    let (kim, you, nobody) = (
        whose(Some("kim"), true),
        whose(None, true),
        whose(None, false),
    );
    assert_eq!(both.place(3, false), Ok((pr(7), yours.clone(), you)));
    assert_eq!(both.place(3, true), Ok((pr(7), own.clone(), kim.clone())));
    // Without an answer of GitHub it is nobody's, also in your copy, which can be on any branch.
    let mut silent = both;
    silent.here.as_mut().unwrap().about = About::default();
    for own in [false, true] {
        assert_eq!(silent.place(3, own).unwrap().2, nobody);
    }
    // Your copy is on the branch of the PR, so what runs there is the code of kim as well.
    let mut same = now(Some(Ok(Found {
        yours: own.clone(),
        on_it: true,
        own: None,
    })));
    assert_eq!(same.place(3, false), Ok((pr(7), own.clone(), kim)));
    same.here.as_mut().unwrap().about.author = None;
    same.here.as_mut().unwrap().about.known = false;
    assert_eq!(same.place(3, false).unwrap().2, nobody);
    // The branch has the name of the PR, but not its newest commit.
    let older = now(Some(Ok(Found {
        yours: own,
        on_it: false,
        own: None,
    })));
    assert_eq!(older.place(3, false).unwrap().2, nobody);
    // The page showed another PR when you clicked.
    assert!(silent.place(2, false).is_err() && silent.place(4, true).is_err());
    let one = now(Some(Ok(Found {
        yours,
        on_it: false,
        own: None,
    })));
    assert!(one.place(3, true).is_err());
    assert!(now(None).place(3, false).is_err());
    assert!(now(Some(Err("not there".into()))).place(3, false).is_err());
    assert!(Now::default().place(0, false).is_err());
}

#[test]
fn it_stands_only_where_a_window_can_have_it() {
    let at = |x: f64, width: f64| At {
        x,
        y: 1.0,
        width,
        height: 1.0,
    };
    assert!(at(300.5, 900.0).fits());
    for wrong in [
        at(-1.0, 9.0),
        at(f64::NAN, 9.0),
        at(0.0, f64::INFINITY),
        at(0.0, 90_000.0),
    ] {
        assert!(!wrong.fits(), "{wrong:?}");
    }
    let look = |code: f64| Look {
        dark: true,
        code,
        text: 13.0,
    };
    assert!(
        look(12.0).fits() && !look(0.0).fits() && !look(400.0).fits() && !look(f64::NAN).fits()
    );
}

#[test]
fn it_shows_once_it_is_drawn_and_on_whole_points() {
    let mut now = now(None);
    now.at = Some(At {
        x: 758.0,
        y: 607.1,
        width: 746.0,
        height: 247.3,
    });
    now.shows = true;
    now.room = (1512.0, 900.0);
    assert_eq!(now.drawn(), None);
    now.hears(Channel::new(|_| Ok(())));
    let whole = At {
        x: 758.0,
        y: 607.0,
        width: 746.0,
        height: 247.0,
    };
    assert_eq!(now.drawn(), Some(whole));
}

#[test]
fn covered_it_goes_out_of_sight_and_keeps_its_place() {
    let at = At {
        x: 1.0,
        y: 2.0,
        width: 300.0,
        height: 40.0,
    };
    let mut now = Now {
        at: Some(at),
        shows: true,
        room: (1100.0, 640.0),
        ..Now::default()
    };
    assert_eq!(now.visible(), Some(at));
    now.shows = false;
    assert_eq!((now.visible(), now.at), (None, Some(at)));
}

#[test]
fn where_you_cannot_see_it_it_does_not_show() {
    let seen = |x: f64, y: f64, width: f64, height: f64| {
        let now = Now {
            at: Some(At {
                x,
                y,
                width,
                height,
            }),
            shows: true,
            room: (1100.0, 640.0),
            ..Now::default()
        };
        now.visible().is_some()
    };
    assert!(seen(0.0, 0.0, 1100.0, 640.0) && seen(758.0, 520.0, 220.0, 70.0));
    // While you make the window smaller, the box is a moment behind.
    assert!(seen(700.0, 500.0, 600.0, 250.0));
    for (x, y, width, height) in [
        (0.0, 0.0, 0.0, 0.0),
        (300.0, 300.0, 1.0, 200.0),
        (300.0, 300.0, 400.0, 2.0),
        (1200.0, 10.0, 400.0, 200.0),
        (10.0, 635.0, 400.0, 200.0),
    ] {
        assert!(!seen(x, y, width, height), "{x} {y} {width} {height}");
    }
}

#[test]
fn the_page_is_told_in_the_words_it_knows() {
    let news = News::Now {
        shows: true,
        look: Look {
            dark: false,
            code: 12.0,
            text: 13.0,
        },
        here: Some(Box::new(Told {
            n: 1,
            repo: "acme/web".into(),
            number: 7,
            author: Some("kim".into()),
            known: true,
            yours: Some(Shown {
                folder: "~/code/web".into(),
                branch: "main".into(),
            }),
            own: None,
            problem: None,
        })),
    };
    assert_eq!(
        json!(news),
        json!({
            "kind": "now", "shows": true, "look": { "dark": false, "code": 12.0, "text": 13.0 },
            "here": {
                "n": 1, "repo": "acme/web", "number": 7, "author": "kim", "known": true,
                "yours": { "folder": "~/code/web", "branch": "main" }, "own": null, "problem": null,
            },
        })
    );
    assert_eq!(
        json!(News::Ended { id: 4 }),
        json!({ "kind": "ended", "id": 4 })
    );
}

#[test]
fn tauri_gives_its_page_no_permission_at_all() {
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/capabilities");
    for file in fs::read_dir(folder).unwrap() {
        let text = fs::read_to_string(file.unwrap().path()).unwrap();
        let given: serde_json::Value = serde_json::from_str(&text).unwrap();
        let windows = given["windows"].as_array().unwrap();
        assert!(!windows.iter().any(|w| {
            let name = w.as_str().unwrap();
            name == WINDOW || name.contains('*')
        }));
        // Tauri also takes the name of a page, or an address from outside.
        assert!(given.get("webviews").is_none() && given.get("remote").is_none());
    }
}

/// Every file of the Rust side, by its path from `src`.
fn sources() -> Vec<(String, String)> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let (mut left, mut all) = (vec![root.clone()], Vec::new());
    while let Some(dir) = left.pop() {
        for entry in fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                left.push(path);
            } else if path.extension().is_some_and(|e| e == "rs") {
                let name = path.strip_prefix(&root).unwrap().to_string_lossy().into();
                all.push((name, fs::read_to_string(&path).unwrap()));
            }
        }
    }
    all
}

/// Whether a file could call into the terminal, by any way Rust has to name it.
fn names_it(text: &str) -> bool {
    text.contains("terminal::") || text.contains("    terminal,\n") || text.contains(", terminal")
}

#[test]
fn nothing_else_in_sift_can_reach_a_shell() {
    let all = sources();
    // Links, plugins, the marketplace, the pet, the AI service, AI sessions, and the hand-over.
    for part in [
        "links",
        "browser",
        "plugins",
        "market",
        "pet",
        "ai",
        "claude",
        "mcp",
        "handoff",
        "pr",
        "notify",
        "commands/doors",
    ] {
        let of_it: Vec<_> = (all.iter())
            .filter(|(path, _)| {
                *path == format!("{part}.rs") || path.starts_with(&format!("{part}/"))
            })
            .collect();
        assert!(!of_it.is_empty(), "{part} has moved");
        for (path, text) in of_it {
            assert!(!names_it(text), "{path} names the terminal");
        }
    }
    let mut who: Vec<&str> = (all.iter())
        .filter(|(path, text)| !path.starts_with("terminal") && names_it(text))
        .map(|(path, _)| &**path)
        .collect();
    who.sort_unstable();
    // They check who asks, turn it off, and end it. A new name here needs a look at what it does with a shell.
    assert_eq!(
        who,
        [
            "commands/mod.rs",
            "commands/sift.rs",
            "main.rs",
            "update.rs",
            "who.rs"
        ]
    );
}

#[test]
fn a_link_cannot_name_it() {
    for link in [
        "sift://terminal",
        "sift://terminal/acme/web/1",
        "terminal://localhost/index.html",
        "sift://pr/acme/web/1/terminal",
    ] {
        assert!(Link::from_sift(link).is_none(), "{link}");
    }
}

#[test]
fn off_covers_all_of_its_commands() {
    let mut all = [
        FEATURE.commands,
        typed::FEATURE.commands,
        page::FEATURE.commands,
    ]
    .concat();
    all.sort_unstable();
    let mut named: Vec<&str> = (crate::commands::names().into_iter())
        .filter(|c| c.contains("terminal"))
        .collect();
    named.sort_unstable();
    assert_eq!(all, named);
    // No command belongs to both pages.
    assert!(all.iter().all(|c| may_use("main", c) != may_use(WINDOW, c)));
}
