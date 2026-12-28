use super::*;
use crate::plugins::engine::tests::{STUCK, as_child};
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
        Some(Said::Parts { parts }) => parts,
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
            { "path": "big.ts", "status": "modified", "add": 900, "del": 0, "patch": null }]),
    );
    assert_eq!(
        pr.seen(&store).unwrap(),
        json!({ "id": 7, "repo": "acme/web", "title": "Change 7", "by": "kim", "risk": "low", "files": [
            { "path": "a.ts", "added": [" three\r", "++i;"], "removed": ["two", "--j;"] },
            { "path": "big.ts", "added": [], "removed": [] },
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
        assert_eq!(parts(said), [Part::Big { big, label }]);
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
