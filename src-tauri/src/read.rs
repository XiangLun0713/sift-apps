//! The commits of a PR, what each one changed, and which files you have viewed.

use crate::{github, pr::PrRef, write::mutate};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::BTreeMap;

#[derive(Debug, PartialEq, Serialize)]
pub struct Commit {
    oid: String,
    title: String,
    body: String,
    who: String,
    at: String,
    /// It only brings in another branch.
    merge: bool,
    /// passing, failing, running, or empty.
    ci: String,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn commit(n: &Value) -> Commit {
    let c = &n["commit"];
    let (head, body) = (s(&c["messageHeadline"]), s(&c["messageBody"]));
    // GitHub cuts a long first line and carries it on in the body.
    let (title, body) = match (head.strip_suffix('…'), body.strip_prefix('…')) {
        (Some(start), Some(rest)) => {
            let (end, rest) = rest.split_once('\n').unwrap_or((rest, ""));
            (format!("{start}{end}"), rest)
        }
        _ => (head.to_string(), body),
    };
    Commit {
        oid: s(&c["oid"]).into(),
        title,
        body: body.trim().into(),
        who: (c["author"]["user"]["login"].as_str())
            .unwrap_or(s(&c["author"]["name"]))
            .into(),
        at: s(&c["committedDate"]).into(),
        merge: c["parents"]["totalCount"].as_u64().unwrap_or(1) > 1,
        ci: match s(&c["statusCheckRollup"]["state"]) {
            "SUCCESS" => "passing",
            "FAILURE" | "ERROR" => "failing",
            "PENDING" | "EXPECTED" => "running",
            _ => "",
        }
        .into(),
    }
}

/// Goes through all pages of a list on a PR.
fn pages(pr: &PrRef, list: &str, fields: &str) -> Result<(String, Vec<Value>), String> {
    let query = format!(
        "query($o:String!,$r:String!,$n:Int!,$a:String){{repository(owner:$o,name:$r){{pullRequest(number:$n){{id {list}(first:100,after:$a){{pageInfo{{hasNextPage endCursor}} nodes{{{fields}}}}}}}}}}}"
    );
    let n = pr.number.to_string();
    let (mut all, mut after) = (Vec::new(), None::<String>);
    loop {
        let mut vars = vec![("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
        if let Some(a) = &after {
            vars.push(("a", a));
        }
        let page = github::graphql(&query, &vars)?;
        let p = &page["data"]["repository"]["pullRequest"];
        let found = &p[list];
        all.extend(found["nodes"].as_array().cloned().unwrap_or_default());
        after = found["pageInfo"]["endCursor"].as_str().map(str::to_string);
        if found["pageInfo"]["hasNextPage"] != true || after.is_none() {
            return Ok((s(&p["id"]).into(), all));
        }
    }
}

pub fn commits(pr: &PrRef) -> Result<Vec<Commit>, String> {
    let fields = "commit{oid messageHeadline messageBody committedDate parents(first:2){totalCount} author{name user{login}} statusCheckRollup{state}}";
    let (_, all) = pages(pr, "commits", fields)?;
    Ok(all.iter().map(commit).collect())
}

/// GitHub lists no more commits of a PR than this, and does not say so.
const MOST: usize = 250;

/// Follows a branch back from `head` to `old`. Every step must be a merge, and what it brought in must come from
/// the target branch: a commit that only this PR has is on its list.
fn only_merges(all: &[Value], head: &str, old: &str) -> bool {
    let own: BTreeMap<&str, Vec<&str>> = (all.iter())
        .map(|n| {
            let parents = n["commit"]["parents"]["nodes"].as_array();
            let parents = parents.into_iter().flatten().map(|p| s(&p["oid"]));
            (s(&n["commit"]["oid"]), parents.collect())
        })
        .collect();
    if all.len() >= MOST {
        return false;
    }
    let mut at = head;
    // Bounded, so that no answer can keep it going round.
    for _ in 0..all.len() {
        match own.get(at).map(Vec::as_slice) {
            Some([first, other]) if !own.contains_key(other) => at = first,
            _ => return false,
        }
        if at == old {
            return true;
        }
    }
    false
}

/// Whether nothing but merges from the target branch came in since an earlier commit. A rebase says no.
pub fn only_merged_since(pr: &Value, old: &str) -> Result<bool, String> {
    let named = PrRef {
        owner: s(&pr["repository"]["owner"]["login"]).into(),
        repo: s(&pr["repository"]["name"]).into(),
        number: pr["number"].as_u64().unwrap_or_default(),
    };
    let (_, all) = pages(
        &named,
        "commits",
        "commit{oid parents(first:3){nodes{oid}}}",
    )?;
    Ok(only_merges(&all, s(&pr["headRefOid"]), old))
}

/// The files one commit changed, in the same form as those of a PR.
pub fn commit_files(pr: &PrRef, oid: &str) -> Result<Vec<Value>, String> {
    if !github::is_commit(oid) {
        return Err("This is not a commit".into());
    }
    let mut all = Vec::new();
    // GitHub gives at most 3,000 files, 300 a page.
    for page in 1..=10 {
        let url = format!(
            "repos/{}/{}/commits/{oid}?per_page=300&page={page}",
            pr.owner, pr.repo
        );
        let out = github::gh(&[
            "api",
            &url,
            "--jq",
            "[.files[]|{path:.filename,status,add:.additions,del:.deletions,patch}]",
        ])?;
        let some: Vec<Value> = serde_json::from_str(&out).map_err(|e| e.to_string())?;
        let last = some.len() < 300;
        all.extend(some);
        if last {
            break;
        }
    }
    Ok(all)
}

#[derive(Debug, Serialize)]
pub struct Viewed {
    /// What GitHub calls the PR when it is told about a file.
    id: String,
    paths: Vec<String>,
}

/// A file that changed after you viewed it does not count, the same as on GitHub.
pub fn viewed(pr: &PrRef) -> Result<Viewed, String> {
    let (id, all) = pages(pr, "files", "path viewerViewedState")?;
    let paths = all
        .iter()
        .filter(|f| f["viewerViewedState"] == "VIEWED")
        .map(|f| s(&f["path"]).to_string())
        .collect();
    Ok(Viewed { id, paths })
}

pub fn set_viewed(id: &str, path: &str, on: bool) -> Result<(), String> {
    let query = if on {
        "mutation($p:ID!,$f:String!){markFileAsViewed(input:{pullRequestId:$p,path:$f}){clientMutationId}}"
    } else {
        "mutation($p:ID!,$f:String!){unmarkFileAsViewed(input:{pullRequestId:$p,path:$f}){clientMutationId}}"
    };
    mutate(query, json!({ "p": id, "f": path }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_cut_title_is_put_together_again() {
        let c = |head: &str, body: &str| {
            let c = commit(
                &json!({ "commit": { "oid": "a", "messageHeadline": head, "messageBody": body, "author": { "name": "Lee", "user": null }, "parents": { "totalCount": 2 }, "statusCheckRollup": { "state": "ERROR" } } }),
            );
            (c.title, c.body, c.who, c.merge, c.ci)
        };
        assert_eq!(
            c("feat: a very long li…", "…ne\n\nWhy it is so"),
            (
                "feat: a very long line".into(),
                "Why it is so".into(),
                "Lee".into(),
                true,
                "failing".into()
            )
        );
        assert_eq!(c("fix: short", "Body").0, "fix: short");
        assert_eq!(c("wait…", "").0, "wait…");
    }

    #[test]
    fn only_merges_from_the_target_branch_count_as_no_change() {
        let all = |list: &[(&str, &[&str])]| -> Vec<Value> {
            (list.iter())
                .map(|(oid, parents)| {
                    let parents: Vec<Value> = parents.iter().map(|p| json!({ "oid": p })).collect();
                    json!({ "commit": { "oid": oid, "parents": { "nodes": parents } } })
                })
                .collect()
        };
        let old: (&str, &[&str]) = ("old", &["start"]);
        assert!(only_merges(
            &all(&[old, ("m", &["old", "main1"])]),
            "m",
            "old"
        ));
        let twice = all(&[old, ("m", &["old", "main1"]), ("n", &["m", "main2"])]);
        assert!(only_merges(&twice, "n", "old"));
        // A commit of the author, before or after the merge.
        let after = all(&[old, ("m", &["old", "main1"]), ("fix", &["m"])]);
        assert!(!only_merges(&after, "fix", "old"));
        // Their own other branch, merged in.
        let side = all(&[old, ("side", &["old"]), ("m", &["old", "side"])]);
        assert!(!only_merges(&side, "m", "old"));
        // Rebased, so the old commit is gone.
        assert!(!only_merges(&all(&[("new", &["main1"])]), "new", "old"));
        assert!(!only_merges(&vec![Value::Null; MOST], "m", "old"));
        assert!(!only_merges(&[], "m", "old"));
    }

    /// `SIFT_PR=owner/repo/1 cargo test read_real_commits -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn read_real_commits() {
        let pr = PrRef::parse(&format!("sift://pr/{}", std::env::var("SIFT_PR").unwrap())).unwrap();
        let all = commits(&pr).unwrap();
        println!(
            "{} commits, {} viewed files",
            all.len(),
            viewed(&pr).unwrap().paths.len()
        );
        for c in all.iter().take(3).chain(all.last()) {
            println!(
                "{} {} {} merge={} {}",
                &c.oid[..7],
                c.who,
                c.ci,
                c.merge,
                c.title
            );
        }
        println!(
            "{} files in the last",
            commit_files(&pr, &all.last().unwrap().oid).unwrap().len()
        );
    }
}
