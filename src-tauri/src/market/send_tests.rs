use super::*;
use std::path::PathBuf;

fn on() -> Config {
    Config {
        send: true,
        ..Config::default()
    }
}
fn names() -> Names {
    let store = Store::memory();
    store.put("files:globex/ledger#3@abc", "[]").unwrap();
    Names::of(&store, &Config::default()).unwrap()
}
/// The company's file with this text, in a folder of its own.
fn company(test: &str, text: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("sift-company-{}-{test}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("company.json");
    std::fs::write(&file, text).unwrap();
    file
}
fn nowhere() -> PathBuf {
    std::env::temp_dir().join("sift-there-is-no-such-file.json")
}

#[test]
fn it_is_off_until_you_turn_it_on() {
    assert!(!Config::default().send);
    let send = |config: &Config| ready(config, &nowhere(), &names(), "Title", "Text");
    assert_eq!(send(&Config::default()), Err(NOT_ON.into()));
    assert_eq!(send(&on()), Ok(()));
}

#[test]
fn a_company_can_lock_it_and_a_file_nobody_can_read_locks_it_too() {
    for (name, text, free) in [
        ("no", r#"{"sendToMarketplace": false}"#, false),
        ("yes", r#"{"sendToMarketplace": true}"#, true),
        ("other", r#"{"somethingElse": 1}"#, true),
        ("word", r#"{"sendToMarketplace": "true"}"#, false),
        ("half", r#"{"sendToMarketplace": tr"#, false),
        ("list", "[]", false),
        ("empty", "", false),
    ] {
        let file = company(name, text);
        let said = ready(&on(), &file, &names(), "Title", "Text");
        let expected = if free { Ok(()) } else { Err(LOCKED.into()) };
        assert_eq!(said, expected, "{name}");
        std::fs::remove_dir_all(file.parent().unwrap()).unwrap();
    }
    // A folder in its place cannot be read as a file.
    assert!(!allows(&std::env::temp_dir()));
}

#[test]
fn the_last_text_is_looked_at_and_the_line_is_named() {
    let send = |title: &str, body: &str| ready(&on(), &nowhere(), &names(), title, body);
    let said = send("Title", "One\nMade for Globex\nThree").unwrap_err();
    assert!(
        said.contains("Nothing was sent. Line 2: “globex” is an owner"),
        "{said}"
    );
    assert!(send("For globex", "Text").unwrap_err().contains("Line 0"));
    let key = format!("ghp_{}", "a1".repeat(18));
    let said = send("Title", &format!("const a = '{key}'")).unwrap_err();
    assert!(
        said.contains("looks like a key") && !said.contains(&key),
        "{said}"
    );
    assert!(
        send("Title", &"long ".repeat(10_000))
            .unwrap_err()
            .contains("40 KB")
    );
    assert!(send("One\nTwo", "Text").is_err());
    assert!(send("Title", " ").is_err());
}

/// A code as Sift makes one.
fn code(name: &str, inside: Value) -> String {
    format!("{name}1-{}", STANDARD.encode(inside.to_string()))
}
fn in_code(text: &str) -> Vec<String> {
    look(&names(), "Title", &format!("```text\n{text}\n```"))
        .into_iter()
        .map(|f| {
            assert_eq!(f.line, 2);
            f.what
        })
        .collect()
}

#[test]
fn a_name_inside_any_code_is_found() {
    // One of these is no code that Sift has yet.
    for name in ["layout", "pet", "space", "theme"] {
        let all = in_code(&code(name, json!({ "n": "Globex view", "l": "1" })));
        assert_eq!(
            all,
            ["“globex” is an owner you work with in Sift"],
            "{name}"
        );
        let clean = code(name, json!({ "n": "Late view", "l": "1" }));
        assert!(in_code(&clean).is_empty(), "{name}");
        // Beside a word such as this one it is no key either, wherever it stands.
        assert!(in_code(&format!("token = '{clean}'")).is_empty(), "{name}");
    }
}

#[test]
fn a_name_is_found_wherever_a_workspace_holds_it() {
    let space = |on: &str, layout: &str, pet: &str| {
        code(
            "space",
            json!({
                "n": "Night",
                "l": code("layout", json!({ "n": layout, "l": "1" })),
                "p": { "on": [on], "off": [], "order": [] },
                "a": { "shown": true, "looks": [code("pet", json!({ "name": pet }))] },
            }),
        )
    };
    assert!(in_code(&space("Count files", "Mine", "Kopi")).is_empty());
    for text in [
        space("Globex count", "Mine", "Kopi"),
        space("Count files", "For globex", "Kopi"),
        space("Count files", "Mine", "Globex cat"),
    ] {
        assert_eq!(
            in_code(&text),
            ["“globex” is an owner you work with in Sift"]
        );
    }
    let key = format!("ghp_{}", "a1".repeat(18));
    let all = in_code(&space("Count files", &key, "Kopi"));
    assert_eq!(
        all,
        ["Inside this code is what looks like a key or a token"]
    );
}

#[test]
fn a_code_that_cannot_be_opened_stays_here() {
    let whole = code("space", json!({ "n": "Late view", "d": "compact" }));
    let half = &whole[..whole.len() - 5];
    let bytes = format!("theme1-{}", STANDARD.encode([0xff; 24]));
    let around = code("space", json!({ "n": "Night", "l": half }));
    let deep = (0..=DEEPEST).fold(whole.clone(), |inner, _| code("box", json!({ "l": inner })));
    for text in [half, &bytes, &around, &deep] {
        let all = in_code(text);
        assert_eq!(all.len(), 1, "{text}: {all:?}");
        assert!(all[0].contains("Sift can't open"), "{all:?}");
    }
    // Words that only look a little like one.
    for text in [
        "h1-title",
        "a utf8-encoded name",
        "col2-wide mp3-player",
        "2026-12-28",
        "layout1-",
    ] {
        assert!(in_code(text).is_empty(), "{text}");
    }
    let real = include_str!("../../../marketplace/themes/hujan/code.txt");
    assert_eq!(look(&names(), "Title", real), []);
}
