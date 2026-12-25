use super::*;
use std::cell::RefCell;

/// One PR into a branch, with the files it changes.
fn pr(store: &Store, number: u64, base: &str, files: &[(&str, &str)]) -> Value {
    let oid = format!("{number:040x}");
    let files: Vec<Value> = (files.iter())
        .map(|(path, status)| json!({ "path": path, "status": status }))
        .collect();
    let name = format!("files:acme/web#{number}@{oid}");
    store.put(&name, &json!(files).to_string()).unwrap();
    json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": number,
        "baseRefName": base, "headRefOid": oid, "mergeable": "MERGEABLE" })
}
fn numbers(pair: &Pair) -> (u64, u64) {
    (pair.0.pr.number, pair.1.pr.number)
}

#[test]
fn only_prs_that_can_clash_are_tried() {
    let store = Store::memory();
    let m = "modified";
    let mut stuck = pr(&store, 6, "main", &[("a.ts", m)]);
    stuck["mergeable"] = "CONFLICTING".into();
    let one = pr(&store, 1, "main", &[("a.ts", m), ("src/x.ts", m)]);
    let queue = json!({ "mine": [one.clone(), stuck], "asked": [
        one,
        pr(&store, 2, "main", &[("a.ts", m)]),
        pr(&store, 3, "main", &[("b.ts", m)]),
        pr(&store, 4, "dates", &[("a.ts", m)]),
        pr(&store, 5, "main", &[("src", "added")]),
    ] });
    let open = open(&store, &queue);
    let all: Vec<_> = pairs(&open).iter().map(numbers).collect();
    assert_eq!(all, [(1, 2), (1, 5)]);
}

#[test]
fn a_renamed_file_rules_nothing_out() {
    let of = |path: &str, status: &str| {
        touched(&json!([{ "path": path, "status": status }]).to_string()).unwrap()
    };
    assert!(may_clash(
        &of("new.ts", "renamed"),
        &of("old.ts", "modified")
    ));
    assert!(!may_clash(
        &of("new.ts", "added"),
        &of("old.ts", "modified")
    ));
}

#[test]
fn a_pair_is_tried_once_until_one_of_them_changes() {
    let store = Store::memory();
    let files = [("a.ts", "modified")];
    let (one, two) = (pr(&store, 1, "main", &files), pr(&store, 2, "main", &files));
    let tried = RefCell::new(Vec::new());
    let go = |queue: Value| {
        round(&store, &queue, |new| {
            for p in new {
                tried.borrow_mut().push(numbers(p));
                store.put(&pair_key(*p), r#"["a.ts"]"#)?;
            }
            Ok(())
        })
    };
    assert_eq!(go(json!({ "asked": [one, two] })), Ok(1));
    assert_eq!(go(json!({ "asked": [two, one] })), Ok(0));
    assert_eq!(known(&store)[0].files, ["a.ts"]);
    let oid = "b".repeat(40);
    let mut pushed = one.clone();
    pushed["headRefOid"] = (&*oid).into();
    let name = format!("files:acme/web#1@{oid}");
    store
        .put(&name, r#"[{"path":"a.ts","status":"modified"}]"#)
        .unwrap();
    assert_eq!(go(json!({ "asked": [pushed, two] })), Ok(1));
    assert_eq!(tried.borrow().len(), 2);
    assert_eq!(go(json!({ "asked": [two] })), Ok(0));
    assert!(known(&store).is_empty(), "one of them is closed");
}

#[test]
fn a_failed_trial_is_no_result() {
    let store = Store::memory();
    let files = [("a.ts", "modified")];
    let queue = json!({ "asked": [pr(&store, 1, "main", &files), pr(&store, 2, "main", &files)] });
    let failed = round(&store, &queue, |_| Err("offline".into()));
    assert_eq!(failed, Err("offline".into()));
    assert!(known(&store).is_empty());
    assert_eq!(
        round(&store, &queue, |new| {
            assert_eq!(new.len(), 1);
            Ok(())
        }),
        Ok(1)
    );
}

#[test]
fn a_pair_that_fails_does_not_hold_up_the_others() {
    let store = Store::memory();
    let files = [("a.ts", "modified")];
    let queue = json!({ "asked": ([1, 2, 3].map(|n| pr(&store, n, "main", &files))) });
    let failed = round(&store, &queue, |new| {
        try_each(&store, new, |pair| {
            Some(match numbers(pair) {
                (1, 2) => Err("git: failed".into()),
                _ => Ok(vec!["a.ts".into()]),
            })
        })
    });
    assert_eq!(
        failed,
        Err("sift://pr/acme/web/1 and sift://pr/acme/web/2: git: failed".into())
    );
    assert_eq!(known(&store).len(), 2);
}

#[test]
fn pairs_that_failed_go_after_those_not_tried_yet() {
    let store = Store::memory();
    let files = [("a.ts", "modified")];
    // Eight PRs make 28 pairs, more than one check tries.
    let prs: Vec<Value> = (1..=8).map(|n| pr(&store, n, "main", &files)).collect();
    let tried = RefCell::new(HashSet::new());
    for _ in 0..2 {
        let done = round(&store, &json!({ "asked": prs }), |new| {
            tried.borrow_mut().extend(new.iter().map(numbers));
            Err("git: failed".into())
        });
        assert!(done.is_err());
    }
    assert_eq!(tried.borrow().len(), 28);
}
