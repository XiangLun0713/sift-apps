//! The plugin Package changes from the marketplace, on made-up diffs, in the engine that runs it.

use super::*;
use crate::plugins::{
    engine::tests::here,
    shape::{Adds, Place},
};
use serde_json::json;

const CODE: &str = include_str!("../../../marketplace/plugins/package-changes/plugin.ts");
const CASES: &str = include_str!("packages.json");

#[derive(Deserialize)]
struct Case {
    why: String,
    files: Value,
    says: Value,
}

fn seen(files: &Value) -> Value {
    let pr = json!({ "owner": "acme", "repo": "web", "number": 7, "commit": "one", "title": "Tidy", "by": "kim",
        "risk": null });
    let asked: Asked = serde_json::from_value(pr).unwrap();
    let store = Store::memory();
    let key = github::files_key_of(&asked.pr, &asked.commit);
    store.put(&key, &files.to_string()).unwrap();
    asked.seen(&store).unwrap()
}

#[test]
fn it_says_what_a_pr_does_to_packages_and_nothing_on_others() {
    let cases: Vec<Case> = serde_json::from_str(CASES).unwrap();
    assert!(!cases.is_empty());
    for Case { why, files, says } in cases {
        let pr = seen(&files);
        let said = here(CODE, &pr).unwrap();
        assert_eq!(said.problems, Vec::<String>::new(), "{why}");
        let fills = vec![Place::List, Place::Panel];
        let wanted = Adds::of_places(fills, &says.to_string()).unwrap().fit(&pr);
        assert_eq!(said, wanted, "{why}");
    }
}

#[test]
fn a_large_change_of_packages_does_not_run_out_of_time() {
    let list: String = (0..400)
        .map(|n| format!("\n-    \"pack-{n}\": \"^1.{n}.0\",\n+    \"pack-{n}\": \"^2.{n}.0\","))
        .collect();
    let lock: String = (0..600)
        .map(|n| format!("\n+    \"node_modules/pack-{n}\": {{\n+      \"version\": \"2.{n}.0\",\n+      \"resolved\": \"https://registry.npmjs.org/pack-{n}/-/pack-{n}-2.{n}.0.tgz\",\n+      \"license\": \"MIT\"\n+    }},"))
        .collect();
    let pr = seen(&json!([
        { "path": "package.json", "patch": format!("@@ -1 +1 @@{list}") },
        { "path": "package-lock.json", "patch": format!("@@ -1 +1 @@{lock}") },
    ]));
    let said = here(CODE, &pr).unwrap();
    assert_eq!(said.list, ["packages", "big step"]);
}
