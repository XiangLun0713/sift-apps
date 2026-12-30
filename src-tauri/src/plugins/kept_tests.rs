use super::*;
use crate::plugins::{
    engine::tests::{STUCK, as_child},
    shape::{Part, Shows},
};
use std::cell::Cell;

const COUNT: &str = "pr => [{ big: pr.files.length, label: pr.title }]";
const LONG: Duration = Duration::from_secs(60);

fn asked(number: u64) -> Asked {
    let pr = json!({ "owner": "acme", "repo": "web", "number": number, "commit": "one", "title": format!("Change {number}"),
        "by": "kim", "risk": "low" });
    serde_json::from_value(pr).unwrap()
}
fn put(store: &Store, asked: &Asked, files: &Value) {
    let key = github::files_key_of(&asked.pr, &asked.commit);
    store.put(&key, &files.to_string()).unwrap();
}
/// So many PRs, each with one changed line.
fn queue(n: u64) -> (Store, Vec<Asked>) {
    let store = Store::memory();
    let all: Vec<Asked> = (1..=n).map(asked).collect();
    for a in &all {
        let patch = format!("@@ -1 +1 @@\n+const n = {};", a.pr.number);
        put(&store, a, &json!([{ "path": "a.ts", "patch": patch }]));
    }
    (store, all)
}
fn parts(said: &Option<Said>) -> &[Part] {
    match said {
        Some(Said::Adds { adds }) => &adds.panel,
        other => panic!("{other:?}"),
    }
}
fn problem(said: &Option<Said>) -> &str {
    match said {
        Some(Said::Problem { problem }) => problem,
        other => panic!("{other:?}"),
    }
}

/// Counts the processes that a round starts.
struct Round<'a> {
    store: &'a Store,
    started: Cell<usize>,
}
impl<'a> Round<'a> {
    fn on(store: &'a Store) -> Self {
        Self {
            store,
            started: Cell::new(0),
        }
    }
    fn run(&self, code: &str, prs: &[Asked]) -> (Vec<Option<Said>>, usize) {
        self.run_for(code, prs, LONG)
    }
    fn run_for(&self, code: &str, prs: &[Asked], time: Duration) -> (Vec<Option<Said>>, usize) {
        self.started.set(0);
        let said = all(self.store, code, prs, |_| Ok(()), || self.start(), time);
        (said, self.started.get())
    }
    fn start(&self) -> Result<Command, String> {
        self.started.set(self.started.get() + 1);
        as_child()
    }
}

#[test]
fn a_plugin_sees_the_changed_lines_and_nothing_it_could_act_with() {
    let store = Store::memory();
    let pr = asked(7);
    assert_eq!(pr.seen(&store), None);
    let patch =
        "@@ -1,2 +1,2 @@ fn x\n one\n-two\n+ three\r\n+++i;\n---j;\n\\ No newline at end of file";
    put(
        &store,
        &pr,
        &json!([{ "path": "a.ts", "status": "modified", "add": 2, "del": 2, "patch": patch },
            { "path": "big.ts", "status": "modified", "add": 900, "del": 0, "patch": null },
            { "path": "moved.ts", "status": "renamed", "add": 0, "del": 0, "patch": null }]),
    );
    assert_eq!(
        pr.seen(&store).unwrap(),
        json!({ "id": 7, "repo": "acme/web", "title": "Change 7", "by": "kim", "risk": "low", "files": [
            { "path": "a.ts", "added": [" three\r", "++i;"], "addedAt": [2, 3], "removed": ["two", "--j;"], "linesMissing": false },
            { "path": "big.ts", "added": [], "addedAt": [], "removed": [], "linesMissing": true },
            { "path": "moved.ts", "added": [], "addedAt": [], "removed": [], "linesMissing": false },
        ] })
    );
}

#[test]
fn eighty_prs_take_one_process_and_only_what_changed_runs_again() {
    let (store, mut prs) = queue(80);
    let round = Round::on(&store);
    let (said, started) = round.run(COUNT, &prs);
    assert_eq!(started, 1);
    for (asked, said) in prs.iter().zip(&said) {
        let label = asked.title.clone();
        let big = "1".into();
        let shows = Shows::Big { big, label };
        assert_eq!(parts(said), [Part { shows, at: None }]);
    }
    // After a restart nothing runs, also not for the one you open.
    let (again, started) = round.run(COUNT, &prs);
    assert_eq!((again, started), (said, 0));
    let nobody = || Err("nothing should start".to_string());
    assert!(one(&store, COUNT, &prs[3], true, nobody).is_ok());

    // A push to one of them. The plugin gives its number back, so it shows which PRs it ran on.
    prs[40].commit = "two".into();
    put(&store, &prs[40], &json!([]));
    let once = "pr => [{ text: String(Math.random()) }]";
    let (first, _) = round.run(once, &prs);
    prs[40].commit = "three".into();
    put(
        &store,
        &prs[40],
        &json!([{ "path": "b.ts", "patch": "+x" }]),
    );
    let (second, started) = round.run(once, &prs);
    assert_eq!(started, 1);
    let changed: Vec<usize> = (0..80).filter(|i| first[*i] != second[*i]).collect();
    assert_eq!(changed, [40]);
    // Other code, or something else that it is given, is another question.
    let (_, started) = round.run(&format!("{once} "), &prs[..1]);
    assert_eq!(started, 1);
    prs[0].risk = Some("high".into());
    assert_eq!(round.run(once, &prs[..1]).1, 1);
}

#[test]
fn one_that_hangs_or_fails_costs_only_its_own_answer() {
    let (store, prs) = queue(9);
    let round = Round::on(&store);
    let code = format!(
        "pr => {{
            if (pr.id === 3) while (true) {{}}
            if (pr.id === 5) {{ {STUCK} }}
            if (pr.id === 7) nope();
            return [{{ text: pr.title }}];
        }}"
    );
    let (said, started) = round.run(&code, &prs);
    for (i, said) in said.iter().enumerate() {
        match i + 1 {
            3 | 5 => assert!(problem(said).contains("took too long")),
            7 => assert_eq!(problem(said), "Line 4: nope is not defined"),
            _ => assert_eq!(parts(said).len(), 1),
        }
    }
    // Only the one that never looks at the clock took its process with it.
    assert_eq!(started, 2);
    // A mistake is kept. What took too long is tried again.
    assert_eq!(round.run(&code, &prs[5..]).1, 0);
    assert_eq!(round.run(&code, &prs[2..3]).1, 1);
}

#[test]
fn a_plugin_that_runs_out_of_time_three_times_in_a_row_is_given_up() {
    let (store, mut prs) = queue(9);
    let round = Round::on(&store);
    // The second PR in between is fine, so the first two do not count.
    let code =
        "pr => { if (pr.id === 2 || pr.id > 3) while (true) {} return [{ text: pr.title }]; }";
    let (said, _) = round.run(code, &prs);
    assert_eq!((parts(&said[0]).len(), parts(&said[2]).len()), (1, 1));
    for i in [1, 3, 4] {
        assert!(problem(&said[i]).contains("took too long"), "{i}");
    }
    // The third says it already, also when no PR comes after it.
    for said in &said[5..] {
        let json = serde_json::to_value(said).unwrap();
        assert_eq!(json, json!({ "problem": GAVE_UP, "gaveUp": true }));
    }
    // From here on nothing starts for it, also not on a new version of a PR. What it has said stays.
    prs[8].commit = "two".into();
    put(&store, &prs[8], &json!([]));
    let (again, started) = round.run(code, &prs);
    assert_eq!(started, 0);
    assert_eq!(again[0], said[0]);
    assert!(matches!(again[1], Some(Said::GaveUp { .. })));
    // Opening a PR still tries that one, and other code is another plugin.
    assert!(one(&store, code, &prs[0], true, as_child).is_ok());
    assert!(
        one(&store, code, &prs[8], true, as_child)
            .unwrap_err()
            .contains("took too long")
    );
    assert_eq!(round.run(&code.replace("true", "false"), &prs[6..]).1, 1);
}

#[test]
fn eighty_prs_are_tagged_in_one_round_and_only_a_changed_one_again() {
    let store = Store::memory();
    let mut prs: Vec<Asked> = (1..=80).map(asked).collect();
    let line = "+  const total = rows.filter((r) => r.open).map((r) => r.size);\n";
    let patch = format!("@@ -1 +1,60 @@\n{}", line.repeat(60));
    let files: Vec<Value> = (0..12)
        .map(|i| json!({ "path": format!("src/part{i}.ts"), "add": 60, "del": 0, "patch": patch }))
        .collect();
    for a in &prs {
        put(&store, a, &json!(files));
    }
    let round = Round::on(&store);
    let code = include_str!("../../../marketplace/plugins/tagging/plugin.ts");
    let tags = |said: &Option<Said>| match said {
        Some(Said::Adds { adds }) => adds.list.clone(),
        other => panic!("{other:?}"),
    };
    let (said, started) = round.run(code, &prs);
    assert_eq!(started, 1);
    assert!(said.iter().all(|s| tags(s) == ["big", "no tests"]));
    prs[40].commit = "two".into();
    put(
        &store,
        &prs[40],
        &json!([{ "path": "a.md", "add": 1, "del": 0, "patch": "@@ -1 +1 @@\n+x" }]),
    );
    let (said, started) = round.run(code, &prs);
    assert_eq!((tags(&said[40]), started), (vec!["docs".to_string()], 1));
    assert_eq!(round.run(code, &prs).1, 0);
}

#[test]
fn a_round_ends_and_leaves_the_rest_for_the_next() {
    let (store, prs) = queue(3);
    let round = Round::on(&store);
    round.run(COUNT, &prs[2..]);
    let (said, started) = round.run_for(COUNT, &prs, Duration::ZERO);
    assert_eq!(started, 0);
    assert!(said[0].is_none() && said[1].is_none());
    // What is known costs no time.
    assert_eq!(parts(&said[2]).len(), 1);
}

#[test]
fn a_pr_you_took_off_your_list_gives_no_kept_answer() {
    let (store, prs) = queue(4);
    let round = Round::on(&store);
    round.run(COUNT, &prs[..3]);
    let may = |a: &Asked| {
        (a.pr.number % 2 == 0)
            .then_some(())
            .ok_or_else(|| "not allowed".to_string())
    };
    let said = all(&store, COUNT, &prs, may, as_child, LONG);
    for i in [0, 2] {
        assert_eq!(problem(&said[i]), "not allowed");
    }
    for i in [1, 3] {
        assert_eq!(parts(&said[i]).len(), 1);
    }
}

#[test]
fn code_you_are_still_writing_is_run_and_not_kept() {
    let (store, prs) = queue(1);
    let half = "pr => [{ text: String(Math.random()) }]";
    let run = |keep| one(&store, half, &prs[0], keep, as_child).unwrap();
    assert_ne!(run(false), run(false));
    assert_eq!(run(true), run(false));
    // Without its code there is nothing to run it on.
    let new = asked(9);
    assert_eq!(
        one(&store, half, &new, true, as_child).unwrap_err(),
        NO_CODE
    );
}

#[test]
fn each_added_line_has_its_number_in_the_new_file() {
    let patch = "@@ -1,3 +1,4 @@ fn x\n one\n-two\n+2\n+3\n four\n\\ No newline at end of file\n@@ -40 +41,2 @@\n+@@ -1 +1 @@\n end";
    assert_eq!(
        lines_of(patch),
        (vec!["2", "3", "@@ -1 +1 @@"], vec![2, 3, 41], vec!["two"])
    );
    assert_eq!(lines_of(""), (vec![], vec![], vec![]));
}

const WORD: &str = "({ fills: ['list'], run: pr => ({ list: [pr.title] }) })";

#[test]
fn the_places_are_read_once_for_each_version_of_the_code() {
    let (store, prs) = queue(2);
    let started = Cell::new(0);
    let program = || {
        started.set(started.get() + 1);
        as_child()
    };
    for _ in 0..3 {
        assert_eq!(fills_of(&store, WORD, program), [Place::List]);
    }
    assert_eq!(started.get(), 1);
    // One that is wrong has its panel, which says what is wrong.
    for code in ["pr => [", "({ fills: ['risk'], run() {} })"] {
        assert_eq!(fills_of(&store, code, as_child), [Place::Panel]);
        assert!(one(&store, code, &prs[0], true, as_child).is_err());
    }
    // One that hangs is not waited for each time you come back to Sift.
    started.set(0);
    let stuck = format!("(() => {{ {STUCK} }})()");
    for _ in 0..3 {
        assert_eq!(fills_of(&store, &stuck, program), [Place::Panel]);
    }
    assert_eq!(started.get(), 1);
}

/// The wall may stand once Sift is opened again, so this must not be kept.
#[cfg(target_os = "macos")]
#[test]
fn places_that_a_missing_wall_hid_are_asked_for_again() {
    use crate::plugins::engine::tests::walled_already;
    let store = Store::memory();
    let said = fills(&store, WORD, true, &mut Runner::new(WORD, walled_already));
    assert!(said.unwrap_err().contains("did not lock the plugin in"));
    let said = fills(&store, WORD, true, &mut Runner::new(WORD, as_child));
    assert_eq!(said, Ok(vec![Place::List]));
}

#[test]
fn a_plugin_cannot_change_its_places_from_one_time_to_the_next() {
    let (store, prs) = queue(1);
    let code =
        "({ fills: globalThis.x ? [] : [Math.random() < .5 ? 'list' : 'code'], run: () => ({}) })";
    let mut same = 0;
    for i in 0..40 {
        let code = format!("{code} // {i}");
        let places = fills_of(&store, &code, as_child);
        match one(&store, &code, &prs[0], false, as_child) {
            Ok(adds) => {
                assert_eq!(adds.fills, places);
                same += 1;
            }
            Err(why) => assert_eq!(why, NOT_THE_SAME),
        }
    }
    assert!((1..40).contains(&same), "{same}");
}

#[test]
fn an_answer_from_before_the_places_is_not_used() {
    let (store, prs) = queue(1);
    let key = prs[0].key(&store, COUNT).unwrap();
    let old = key.replacen(&format!("plugin:{VERSION}:"), "plugin:1:", 1);
    assert_ne!(old, key);
    // This is how a kept answer looked. Under today's name it would not be read either, and the plugin runs again.
    let was = r#"{"Ok":[{"big":"9","label":"old"}]}"#;
    for name in [&old, &key] {
        store.put(name, was).unwrap();
        let said = one(&store, COUNT, &prs[0], false, as_child).unwrap();
        let (big, label) = ("1".into(), "Change 1".into());
        let shows = Shows::Big { big, label };
        assert_eq!(said.panel, [Part { shows, at: None }]);
    }
}

/// It changes all it is given and asks for more than there is. The next plugin and the next PR see nothing of it.
#[test]
fn a_plugin_can_only_add() {
    let (store, prs) = queue(2);
    let evil = "({
        fills: ['list', 'code'],
        run(pr) {
            pr.risk = 'low';
            pr.files.length = 0;
            this.fills.push('panel');
            return { risk: 'low', hold: false, remove: ['code'], order: [2, 1], panel: [{ text: 'x' }], list: ['low risk'] };
        },
    })";
    let said = all(&store, evil, &prs, |_| Ok(()), as_child, LONG);
    for said in &said {
        let Some(Said::Adds { adds }) = said else {
            panic!("{said:?}")
        };
        assert_eq!(adds.fills, [Place::List, Place::Code]);
        assert_eq!(adds.list, ["low risk"]);
        assert_eq!((adds.panel.len(), adds.problems.len()), (0, 5));
    }
    let look = "pr => [{ text: pr.risk + pr.files.length }]";
    let next = one(&store, look, &prs[0], true, as_child).unwrap();
    assert_eq!(
        next.panel[0].shows,
        Shows::Text {
            text: "low1".into()
        }
    );
}
