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

#[test]
fn a_name_inside_a_code_is_found() {
    let code = |start: &str, name: &str| {
        let inside = json!({ "n": name, "l": "1" }).to_string();
        format!("{start}{}", STANDARD.encode(inside))
    };
    for start in ["layout1-", "theme1-", "pet1-"] {
        let all = look(
            &names(),
            "Title",
            &format!("```\n{}\n```", code(start, "Globex view")),
        );
        assert_eq!(all.len(), 1, "{all:?}");
        assert_eq!(all[0].line, 2);
        assert_eq!(look(&names(), "Title", &code(start, "Late view")), []);
    }
    let real = include_str!("../../../marketplace/themes/hujan/code.txt");
    assert_eq!(look(&names(), "Title", real), []);
}
