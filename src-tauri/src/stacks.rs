//! The PRs that stand on each other: every layer of a stack, also those that nobody asked you about.

use crate::{
    app::ours,
    feature, github,
    pr::{PrRef, is_name},
    store::Store,
};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use tauri::{AppHandle, State, ipc::Response};

pub mod merge;

feature![stack_layers, stack_files];

/// How far a stack is followed up and down when GitHub does not know it as one.
const FAR: usize = 30;

#[derive(Debug, PartialEq, Serialize)]
pub struct Layer {
    pr: Value,
    /// How many commits of the layer below this one does not have yet. Null when that is not known.
    behind: Option<u64>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Stack {
    /// The branch the lowest layer goes into.
    base: String,
    /// From the bottom up.
    layers: Vec<Layer>,
    /// More than one PR stands on the last layer, so there is no single way up from it.
    forks: bool,
}

/// Every layer of the stack a PR is in. A PR that stands alone is its only layer.
#[tauri::command(async)]
fn stack_layers(app: AppHandle, pr: PrRef) -> Result<Stack, String> {
    ours(&app, &pr)?;
    look(&pr)
}

/// The changed files of one layer, and what each renamed one was called before.
#[tauri::command(async)]
fn stack_files(app: AppHandle, store: State<'_, Store>, pr: Value) -> Result<Response, String> {
    let name = named(&pr).ok_or("This is not a PR")?;
    ours(&app, &name)?;
    let files = github::files(&store, &pr)?;
    let names = names(&store, &name, &pr, &files)?;
    Ok(Response::new(format!(
        r#"{{"files":{files},"names":{names}}}"#
    )))
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

pub fn named(pr: &Value) -> Option<PrRef> {
    let (owner, repo) = (
        s(&pr["repository"]["owner"]["login"]),
        s(&pr["repository"]["name"]),
    );
    (is_name(owner) && is_name(repo)).then_some(PrRef {
        owner: owner.into(),
        repo: repo.into(),
        number: pr["number"].as_u64()?,
    })
}

/// The list of files Sift keeps does not hold old names. They are asked for only when something was renamed.
fn names(store: &Store, name: &PrRef, pr: &Value, files: &str) -> Result<String, String> {
    let files: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    if !files.iter().any(|f| f["status"] == "renamed") {
        return Ok("{}".into());
    }
    let key = format!(
        "names:{name}@{} into {}",
        s(&pr["headRefOid"]),
        s(&pr["baseRefName"])
    );
    if let Some(known) = store.get(&key) {
        return Ok(known);
    }
    let mut all = BTreeMap::new();
    for page in 1..=files.len().div_ceil(100).clamp(1, 30) {
        let url = format!(
            "repos/{}/{}/pulls/{}/files?per_page=100&page={page}",
            name.owner, name.repo, name.number
        );
        let out = github::gh(&[
            "api",
            &url,
            "--jq",
            r#"[.[]|select(.status=="renamed")|[.filename,.previous_filename]]"#,
        ])?;
        all.extend(serde_json::from_str::<Vec<(String, String)>>(&out).map_err(|e| e.to_string())?);
    }
    let text = json!(all).to_string();
    store.put(&key, &text)?;
    Ok(text)
}

fn nodes(v: &Value) -> Vec<Value> {
    v["nodes"].as_array().cloned().unwrap_or_default()
}

fn look(pr: &PrRef) -> Result<Stack, String> {
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    let query = format!(
        "query($o:String!,$r:String!,$n:Int!){{repository(owner:$o,name:$r){{pullRequest(number:$n){{...F isCrossRepository stack{{baseRefName}}}}}}}} {}",
        github::PR
    );
    let mut found = github::graphql(&query, &vars)?;
    let start = found["data"]["repository"]["pullRequest"].take();
    if !start["number"].is_u64() {
        return Err("GitHub does not know this PR".into());
    }
    let (base, prs, forks) = if start["stack"].is_object() {
        (s(&start["stack"]["baseRefName"]).into(), native(pr)?, false)
    } else {
        let main = s(&start["repository"]["defaultBranchRef"]["name"]).to_string();
        let (prs, forks) = walk(start, &main, |side, branch| beside(pr, side, branch))?;
        (s(&prs[0]["baseRefName"]).into(), prs, forks)
    };
    // Without this the stack can still be read, so a failure here only leaves it unsaid.
    let mut behind = behind(pr, &prs).unwrap_or_default();
    behind.resize(prs.len(), None);
    let layers = (prs.into_iter().zip(behind))
        .map(|(pr, behind)| Layer { pr, behind })
        .collect();
    Ok(Stack {
        base,
        layers,
        forks,
    })
}

/// The layers of a stack that was made on GitHub, as GitHub orders them.
pub fn native(pr: &PrRef) -> Result<Vec<Value>, String> {
    let query = format!(
        "query($o:String!,$r:String!,$n:Int!,$a:String){{repository(owner:$o,name:$r){{pullRequest(number:$n){{stack{{entries(first:30,after:$a){{pageInfo{{hasNextPage endCursor}} nodes{{position pullRequest{{...F isCrossRepository}}}}}}}}}}}}}} {}",
        github::PR
    );
    let n = pr.number.to_string();
    let (mut all, mut after) = (Vec::new(), None::<String>);
    loop {
        let mut vars = vec![("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
        if let Some(a) = &after {
            vars.push(("a", a));
        }
        let page = github::graphql(&query, &vars)?;
        let found = &page["data"]["repository"]["pullRequest"]["stack"]["entries"];
        all.extend(nodes(found));
        after = found["pageInfo"]["endCursor"].as_str().map(str::to_string);
        if found["pageInfo"]["hasNextPage"] != true || after.is_none() {
            return ordered(all);
        }
    }
}

fn ordered(mut entries: Vec<Value>) -> Result<Vec<Value>, String> {
    entries.sort_by_key(|e| e["position"].as_u64());
    // A layer you may not see would leave a hole that nothing else shows.
    if entries.is_empty() || entries.iter().any(|e| !e["pullRequest"].is_object()) {
        return Err("GitHub did not give every layer of this stack".into());
    }
    Ok(entries
        .into_iter()
        .map(|mut e| e["pullRequest"].take())
        .collect())
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Side {
    /// PRs whose own branch this is.
    From,
    /// PRs that go into this branch.
    Into,
}

fn beside(pr: &PrRef, side: Side, branch: &str) -> Result<Vec<Value>, String> {
    let by = match side {
        Side::From => "headRefName",
        Side::Into => "baseRefName",
    };
    let query = format!(
        "query($o:String!,$r:String!,$b:String!){{repository(owner:$o,name:$r){{pullRequests({by}:$b,states:[OPEN],first:10){{nodes{{...F isCrossRepository}}}}}}}} {}",
        github::PR
    );
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("b", branch)];
    let found = github::graphql(&query, &vars)?;
    Ok(nodes(&found["data"]["repository"]["pullRequests"]))
}

/// Follows the branches down to `main` and up to the last PR. Also says whether the way up splits.
fn walk(
    start: Value,
    main: &str,
    beside: impl Fn(Side, &str) -> Result<Vec<Value>, String>,
) -> Result<(Vec<Value>, bool), String> {
    let mut all = vec![start];
    let new = |all: &[Value], p: &Value| !all.iter().any(|x| x["number"] == p["number"]);
    for _ in 0..FAR {
        let base = s(&all[0]["baseRefName"]);
        if base == main {
            break;
        }
        // A fork can have a branch of the same name, which nothing here goes into.
        let below = beside(Side::From, base)?
            .into_iter()
            .find(|p| p["isCrossRepository"] != true && new(&all, p));
        let Some(below) = below else { break };
        all.insert(0, below);
    }
    for _ in 0..FAR {
        let top = &all[all.len() - 1];
        // Nothing here can go into the branch of a fork, or into the main one as if it were a layer.
        if top["isCrossRepository"] == true || top["headRefName"] == main {
            break;
        }
        let mut above = beside(Side::Into, s(&top["headRefName"]))?;
        above.retain(|p| new(&all, p));
        if above.len() > 1 {
            return Ok((all, true));
        }
        let Some(next) = above.pop() else { break };
        all.push(next);
    }
    Ok((all, false))
}

/// One question for all layers: how many commits of the one below each does not have.
fn question(prs: &[Value]) -> Option<(String, Vec<(String, String)>)> {
    let (mut takes, mut asks, mut vars) = (String::new(), String::new(), Vec::new());
    for (i, two) in prs.windows(2).enumerate() {
        let open = two.iter().all(|p| p["state"] == "OPEN");
        if !open || two[1]["isCrossRepository"] == true {
            continue;
        }
        takes.push_str(&format!(",$b{i}:String!,$h{i}:String!"));
        asks.push_str(&format!(
            " a{i}:ref(qualifiedName:$b{i}){{compare(headRef:$h{i}){{behindBy}}}}"
        ));
        let below = format!("refs/heads/{}", s(&two[0]["headRefName"]));
        vars.push((format!("b{i}"), below));
        vars.push((format!("h{i}"), s(&two[1]["headRefName"]).to_string()));
    }
    (!vars.is_empty()).then(|| {
        let query = format!(
            "query($o:String!,$r:String!{takes}){{repository(owner:$o,name:$r){{{asks}}}}}"
        );
        (query, vars)
    })
}

fn behind(pr: &PrRef, prs: &[Value]) -> Result<Vec<Option<u64>>, String> {
    let Some((query, more)) = question(prs) else {
        return Ok(Vec::new());
    };
    let mut vars = vec![("o", &*pr.owner), ("r", &*pr.repo)];
    vars.extend(more.iter().map(|(k, v)| (&**k, &**v)));
    let found = github::graphql(&query, &vars)?;
    let of =
        |i: usize| found["data"]["repository"][format!("a{i}")]["compare"]["behindBy"].as_u64();
    Ok((0..prs.len())
        .map(|i| i.checked_sub(1).and_then(of))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pr(number: u64, from: &str, into: &str) -> Value {
        json!({ "number": number, "headRefName": from, "baseRefName": into, "state": "OPEN", "isCrossRepository": false })
    }
    /// The numbers of the stack that is found from the first of these PRs, and whether it splits.
    fn stack(all: &[Value]) -> (Vec<u64>, bool) {
        let (prs, forks) = walk(all[0].clone(), "main", |side, branch| {
            let by = match side {
                Side::From => "headRefName",
                Side::Into => "baseRefName",
            };
            Ok(all.iter().filter(|p| p[by] == branch).cloned().collect())
        })
        .unwrap();
        let numbers = prs.iter().filter_map(|p| p["number"].as_u64()).collect();
        (numbers, forks)
    }

    #[test]
    fn follows_the_branches_down_and_up() {
        let all = [
            pr(5, "b", "a"),
            pr(9, "a", "main"),
            pr(2, "c", "b"),
            pr(7, "x", "main"),
        ];
        assert_eq!(stack(&all), (vec![9, 5, 2], false));
        assert_eq!(stack(&[pr(7, "x", "main")]), (vec![7], false));
    }

    #[test]
    fn stops_where_the_way_up_splits() {
        let all = [pr(1, "a", "main"), pr(2, "b", "a"), pr(3, "c", "a")];
        assert_eq!(stack(&all), (vec![1], true));
    }

    #[test]
    fn a_fork_with_the_same_branch_name_is_not_a_layer() {
        let mut fork = pr(4, "a", "main");
        fork["isCrossRepository"] = true.into();
        assert_eq!(
            stack(&[pr(2, "b", "a"), fork.clone()]),
            (vec![2], false),
            "below"
        );
        assert_eq!(stack(&[fork, pr(2, "b", "a")]), (vec![4], false), "above");
    }

    #[test]
    fn branches_that_go_in_a_circle_end() {
        let all = [pr(1, "a", "b"), pr(2, "b", "a")];
        assert_eq!(stack(&all), (vec![2, 1], false));
    }

    #[test]
    fn a_stack_with_a_layer_you_may_not_see_is_refused() {
        let entry = |at: u64, p: Value| json!({ "position": at, "pullRequest": p });
        let two = vec![entry(2, pr(5, "b", "a")), entry(1, pr(9, "a", "main"))];
        let numbers: Vec<_> = (ordered(two).unwrap().iter())
            .map(|p| p["number"].clone())
            .collect();
        assert_eq!(numbers, [9, 5]);
        assert!(ordered(vec![entry(1, Value::Null)]).is_err());
    }

    #[test]
    fn branch_names_never_become_part_of_the_question() {
        let mut merged = pr(1, "a", "main");
        merged["state"] = "MERGED".into();
        let odd = "x\"){evil}";
        let (query, vars) = question(&[merged, pr(2, odd, "a"), pr(3, "c", odd)]).unwrap();
        assert!(!query.contains("evil"));
        assert_eq!(
            vars,
            [
                ("b1".to_string(), format!("refs/heads/{odd}")),
                ("h1".into(), "c".into())
            ]
        );
        assert_eq!(question(&[pr(1, "a", "main")]), None);
    }

    #[test]
    fn only_a_real_name_is_a_pr() {
        let of = |owner: &str| {
            named(
                &json!({ "repository": { "name": "web", "owner": { "login": owner } }, "number": 1 }),
            )
        };
        assert!(of("acme").is_some());
        assert!(of("../acme").is_none() && of("").is_none());
    }

    /// `SIFT_PR=owner/repo/1 cargo test look_at_a_real_stack -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn look_at_a_real_stack() {
        let pr = PrRef::parse(&format!("sift://pr/{}", std::env::var("SIFT_PR").unwrap())).unwrap();
        let found = look(&pr).unwrap();
        println!("into {}, forks: {}", found.base, found.forks);
        for l in found.layers {
            println!(
                "#{} {} behind {:?}",
                l.pr["number"], l.pr["state"], l.behind
            );
        }
    }
}
