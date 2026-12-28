use super::*;
use serde_json::json;

fn pr() -> Value {
    json!({ "files": [
        { "path": "src/a.ts", "added": ["one", "two"], "addedAt": [4, 9], "removed": [] },
        { "path": "src/many.ts", "added": [], "addedAt": (1..=40).collect::<Vec<u64>>(), "removed": [] },
    ] })
}
fn from(fills: &[Place], given: Value) -> Adds {
    Adds::of_places(fills.into(), &given.to_string())
        .unwrap()
        .fit(&pr())
}
fn mark(path: &str, line: u64) -> Value {
    json!({ "path": path, "line": line, "text": "Look here" })
}

#[test]
fn what_it_did_not_name_is_thrown_away_and_said() {
    let said = from(
        &[Place::List],
        json!({ "list": ["no tests"], "code": [mark("src/a.ts", 4)], "risk": "low", "hide": ["code"], "brief": null }),
    );
    assert_eq!(said.list, ["no tests"]);
    assert_eq!(
        said,
        Adds {
            fills: vec![Place::List],
            list: vec!["no tests".into()],
            problems: vec![
                "It gave something for “code”, which is not in its fills. Sift threw that away."
                    .into(),
                "“hide” is not a place that a plugin can fill. Sift threw that away.".into(),
                "“risk” is not a place that a plugin can fill. Sift threw that away.".into(),
            ],
            ..Adds::default()
        }
    );
}

#[test]
fn the_list_has_room_for_two_short_words() {
    let said = from(
        &[Place::List],
        json!({ "list": ["  no\n tests ", "a word that is much too long for a row", "three", ""] }),
    );
    assert_eq!(said.list, ["no tests", "a word that is much too…"]);
    assert!(said.list.iter().all(|w| w.chars().count() <= 24));
    assert_eq!(said.problems.len(), 2, "{:?}", said.problems);
    let exact = "x".repeat(24);
    assert_eq!(
        from(&[Place::List], json!({ "list": [exact] })).list,
        [exact]
    );
    let words = |all| from(&[Place::List], json!({ "list": all })).list;
    assert_eq!(words(json!(["old", " old", "new"])), ["old", "new"]);
    let long = "a word that is much too long";
    assert_eq!(words(json!([long, format!("{long} again")])).len(), 1);
}

#[test]
fn a_mark_stands_only_on_a_line_that_the_pr_adds() {
    let said = from(
        &[Place::Code],
        json!({ "code": [mark("src/a.ts", 9), mark("src/a.ts", 5), mark("../secrets", 1)] }),
    );
    assert_eq!(said.code.len(), 1);
    assert_eq!((&*said.code[0].path, said.code[0].line), ("src/a.ts", 9));
    assert!(said.problems[0].starts_with("Line 5 of src/a.ts"));
    assert!(said.problems[1].starts_with("“../secrets” is not a file"));

    let many: Vec<_> = (1..=40).map(|n| mark("src/many.ts", n)).collect();
    let said = from(&[Place::Code], json!({ "code": many }));
    assert_eq!(said.code.len(), 20);
    assert_eq!(
        said.problems,
        ["It marked 40 lines, and Sift shows the first 20."]
    );
    // The same mistake on every line is told a few times, not always.
    let wrong: Vec<_> = (50..90).map(|n| mark("src/a.ts", n)).collect();
    let said = from(&[Place::Code], json!({ "code": wrong }));
    assert_eq!((said.code.len(), said.problems.len()), (0, 5));
}

#[test]
fn a_part_leads_only_into_this_pr() {
    let to = |path: &str| json!({ "text": "Here", "at": { "path": path, "line": 4 } });
    let said = from(
        &[Place::Brief, Place::Log],
        json!({ "brief": [to("src/a.ts"), to("https://example.com")], "log": [to("/etc/hosts")] }),
    );
    let at = |p: &Part| p.at.as_ref().map(|a| (a.path.clone(), a.line));
    assert_eq!(at(&said.brief[0]), Some(("src/a.ts".into(), 4)));
    assert_eq!((at(&said.brief[1]), at(&said.log[0])), (None, None));
    // The part itself stays.
    assert_eq!((said.brief.len(), said.log.len()), (2, 1));
    assert_eq!(said.problems.len(), 2);
}

#[test]
fn a_mistake_in_a_place_says_which() {
    let wrong = |place, given: Value| Adds::of_places(vec![place], &given.to_string()).unwrap_err();
    assert_eq!(wrong(Place::Panel, json!([])), NO_PLACES);
    assert_eq!(wrong(Place::Panel, json!({ "panel": "x" })), NO_LIST);
    assert_eq!(wrong(Place::List, json!({ "list": "x" })), NO_WORDS);
    assert_eq!(wrong(Place::List, json!({ "list": [{}] })), NO_WORDS);
    let no_line = json!({ "code": [mark("a", 1), { "path": "a", "text": "x" }] });
    assert!(wrong(Place::Code, no_line).starts_with("Sift cannot draw mark 2"));
    let half = json!({ "log": [{ "text": "x", "at": { "path": "a" } }] });
    assert!(wrong(Place::Log, half).starts_with("Sift cannot draw part 1"));
}

#[test]
fn the_window_gets_these_names() {
    let said = from(
        &[Place::Panel, Place::Code],
        json!({ "panel": [{ "big": 2, "at": { "path": "src/a.ts", "line": 4 } }], "code": [mark("src/a.ts", 4)] }),
    );
    let json = json!({
        "fills": ["panel", "code"],
        "panel": [{ "big": "2", "label": "", "at": { "path": "src/a.ts", "line": 4 } }],
        "brief": [], "comments": [], "log": [], "list": [],
        "code": [{ "path": "src/a.ts", "line": 4, "text": "Look here" }],
        "problems": [],
    });
    assert_eq!(serde_json::to_value(&said).unwrap(), json);
    // It is kept as text, and has to come back the same.
    assert_eq!(serde_json::from_value::<Adds>(json).unwrap(), said);
}

/// `scripts/plugins.test.ts` asks the type checker the same, so that it lets through what Sift draws and nothing else.
#[test]
fn what_it_takes_is_what_the_types_say() {
    let cases: Vec<Value> = serde_json::from_str(include_str!("../../plugins/cases.json")).unwrap();
    let every = [
        Place::Panel,
        Place::Brief,
        Place::Comments,
        Place::Log,
        Place::List,
        Place::Code,
    ];
    for c in cases {
        let said = Adds::of_places(every.into(), &c["gives"].to_string());
        assert_eq!(said.is_ok(), c["fits"] == true, "{}", c["why"]);
    }
}
