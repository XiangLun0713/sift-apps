//! What a conversation holds beyond its text: reactions, and changes a reviewer suggests.

use crate::{
    github,
    pr::PrRef,
    write::{self, mutate},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Serialize;
use serde_json::{Value, json};
use std::thread;

const LOOK: &str = "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){nameWithOwner pullRequest(number:$n){viewerDidAuthor isCrossRepository state headRefName headRefOid reviewThreads(first:60){nodes{id isResolved isOutdated diffSide path line startLine comments(first:20){nodes{id body author{login} reactionGroups{content viewerHasReacted reactors{totalCount}}}}}}}}}";
pub const REACTIONS: [&str; 8] = [
    "THUMBS_UP",
    "THUMBS_DOWN",
    "LAUGH",
    "HOORAY",
    "CONFUSED",
    "HEART",
    "ROCKET",
    "EYES",
];

#[derive(Debug, PartialEq, Serialize)]
pub struct Reaction {
    content: String,
    count: u64,
    mine: bool,
}

/// A comment on the PR as a whole, or the text of a review.
#[derive(Debug, PartialEq, Serialize)]
pub struct Remark {
    id: String,
    who: String,
    bot: bool,
    at: String,
    /// What the review decided. Empty for a plain comment.
    review: String,
    html: String,
    hidden: bool,
    reactions: Vec<Reaction>,
}

#[derive(Debug, Serialize)]
pub struct Talk {
    extras: Vec<Extra>,
    remarks: Vec<Remark>,
}

/// New text for whole lines of the file as it is now.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Change {
    pub from: usize,
    pub to: usize,
    pub text: String,
}

#[derive(Debug, Serialize)]
pub struct Extra {
    id: String,
    thread: String,
    reactions: Vec<Reaction>,
    /// The comment without the suggested code. Only there when `change` is.
    words: Option<String>,
    change: Option<Change>,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn nodes(v: &Value) -> impl Iterator<Item = &Value> {
    v["nodes"].as_array().into_iter().flatten()
}

/// The code in a comment's one `suggestion` block, and the words around it.
fn suggestion(body: &str) -> Option<(String, String)> {
    let (mut code, mut words, mut found) = (Vec::new(), Vec::new(), 0);
    let mut fence = None::<usize>;
    for line in body.lines() {
        let bare = line.trim_start();
        let ticks = bare.chars().take_while(|c| *c == '`').count();
        match fence {
            None if ticks >= 3 && bare[ticks..].trim() == "suggestion" => {
                fence = Some(ticks);
                found += 1;
            }
            None => words.push(line),
            Some(n) if ticks >= n && bare[ticks..].trim().is_empty() => fence = None,
            Some(_) => code.push(line),
        }
    }
    // With two of them it is not clear which one is meant.
    (found == 1 && fence.is_none()).then(|| (code.join("\n"), words.join("\n").trim().to_string()))
}

/// Only for lines that still stand where the reviewer saw them.
fn change(thread: &Value, body: &str) -> Option<(Change, String)> {
    if thread["isResolved"] == true || thread["isOutdated"] == true || thread["diffSide"] != "RIGHT"
    {
        return None;
    }
    let to = thread["line"].as_u64()? as usize;
    let from = thread["startLine"].as_u64().map_or(to, |n| n as usize);
    let (text, words) = suggestion(body)?;
    (from >= 1 && from <= to).then_some((Change { from, to, text }, words))
}

fn fetch(pr: &PrRef) -> Result<Value, String> {
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    Ok(github::graphql(LOOK, &vars)?["data"]["repository"].take())
}

const REMARKS: &str = "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){comments(last:100){nodes{id isMinimized author{__typename login} bodyHTML createdAt reactionGroups{content viewerHasReacted reactors{totalCount}}}} reviews(last:60){nodes{id isMinimized state author{__typename login} bodyHTML submittedAt reactionGroups{content viewerHasReacted reactors{totalCount}}}}}}}";

fn reactions(c: &Value) -> Vec<Reaction> {
    let groups = c["reactionGroups"].as_array().into_iter().flatten();
    groups
        .map(|g| Reaction {
            content: s(&g["content"]).into(),
            count: g["reactors"]["totalCount"].as_u64().unwrap_or(0),
            mine: g["viewerHasReacted"] == true,
        })
        .filter(|r| r.count > 0)
        .collect()
}

fn remarks(pr: &Value) -> Vec<Remark> {
    let one = |c: &Value, time: &str| Remark {
        id: s(&c["id"]).into(),
        who: c["author"]["login"].as_str().unwrap_or("ghost").into(),
        bot: c["author"]["__typename"] == "Bot",
        at: s(&c[time]).into(),
        review: s(&c["state"]).into(),
        html: s(&c["bodyHTML"]).into(),
        hidden: c["isMinimized"] == true,
        reactions: reactions(c),
    };
    let mut all: Vec<Remark> = nodes(&pr["comments"])
        .map(|c| one(c, "createdAt"))
        .chain(nodes(&pr["reviews"]).map(|r| one(r, "submittedAt")))
        // Most reviews only carry comments on lines. One that is not sent yet has no time.
        .filter(|r| !r.html.trim().is_empty() && !r.at.is_empty())
        .collect();
    all.sort_by(|a, b| a.at.cmp(&b.at));
    all
}

pub fn talk(pr: &PrRef) -> Result<Talk, String> {
    let n = pr.number.to_string();
    let vars = [("o", &*pr.owner), ("r", &*pr.repo), ("n", &*n)];
    let (lines, whole) = thread::scope(|t| {
        let lines = t.spawn(|| extras(pr));
        (lines.join().unwrap(), github::graphql(REMARKS, &vars))
    });
    Ok(Talk {
        extras: lines?,
        remarks: remarks(&whole?["data"]["repository"]["pullRequest"]),
    })
}

pub fn say(pr: &PrRef, text: &str, images: &[github::Image]) -> Result<String, String> {
    if text.trim().is_empty() {
        return Err("Write a comment first".into());
    }
    if !images.is_empty() {
        return github::with_pictures(pr, "comment", text.trim(), images);
    }
    let url = format!(
        "repos/{}/{}/issues/{}/comments",
        pr.owner, pr.repo, pr.number
    );
    github::send(
        &["api", &url, "--method", "POST", "--input", "-", "--silent"],
        &json!({ "body": text.trim() }),
    )
    .map(|()| String::new())
}

fn extras(pr: &PrRef) -> Result<Vec<Extra>, String> {
    let repo = fetch(pr)?;
    let mut all = Vec::new();
    for t in nodes(&repo["pullRequest"]["reviewThreads"]) {
        for c in nodes(&t["comments"]) {
            let (change, words) = change(t, s(&c["body"])).unzip();
            all.push(Extra {
                id: s(&c["id"]).into(),
                thread: s(&t["id"]).into(),
                reactions: reactions(c),
                words,
                change,
            });
        }
    }
    Ok(all)
}

pub fn react(comment: &str, content: &str, on: bool) -> Result<(), String> {
    if !REACTIONS.contains(&content) {
        return Err("GitHub does not have this reaction".into());
    }
    mutate(
        if on {
            "mutation($s:ID!,$c:ReactionContent!){addReaction(input:{subjectId:$s,content:$c}){clientMutationId}}"
        } else {
            "mutation($s:ID!,$c:ReactionContent!){removeReaction(input:{subjectId:$s,content:$c}){clientMutationId}}"
        },
        json!({ "s": comment, "c": content }),
    )
}

/// Keeps the file's own line endings, and whether it ends with one.
fn changed(file: &str, c: &Change) -> Result<String, String> {
    let lines: Vec<&str> = file.split_inclusive('\n').collect();
    if c.from == 0 || c.from > c.to || c.to > lines.len() {
        return Err("These lines are no longer in the file".into());
    }
    let last = lines[c.to - 1];
    let end = if last.ends_with("\r\n") {
        "\r\n"
    } else if last.ends_with('\n') {
        "\n"
    } else {
        ""
    };
    let mut new = String::new();
    if !c.text.is_empty() {
        let middle = if end.is_empty() { "\n" } else { end };
        new = c.text.lines().collect::<Vec<_>>().join(middle);
        new.push_str(end);
    }
    let out = [lines[..c.from - 1].concat(), new, lines[c.to..].concat()].concat();
    if out == file {
        return Err("The file already has this change".into());
    }
    Ok(out)
}

/// The one change that was confirmed, on the commit that was on screen.
fn chosen<'a>(
    repo: &'a Value,
    comment: &str,
    commit: &str,
    text: &str,
) -> Result<(&'a Value, Change), String> {
    let p = &repo["pullRequest"];
    if p["viewerDidAuthor"] != true || p["isCrossRepository"] == true || p["state"] != "OPEN" {
        return Err("This is not an open PR of yours".into());
    }
    if !github::is_commit(commit) || s(&p["headRefOid"]) != commit {
        return Err(
            "There is a newer commit than the one on screen, so nothing was changed.".into(),
        );
    }
    let (thread, body) = nodes(&p["reviewThreads"])
        .find_map(|t| {
            let c = nodes(&t["comments"]).find(|c| s(&c["id"]) == comment)?;
            Some((t, s(&c["body"])))
        })
        .ok_or("The comment is gone")?;
    let (change, _) = change(thread, body).ok_or("This suggestion no longer fits the code")?;
    if change.text != text {
        return Err("The reviewer has edited the suggestion. Look at it again.".into());
    }
    Ok((thread, change))
}

/// GitHub has no call for this, so Sift makes the same commit itself.
pub fn apply(pr: &PrRef, comment: &str, commit: &str, text: &str) -> Result<(), String> {
    let repo = fetch(pr)?;
    let (thread, change) = chosen(&repo, comment, commit, text)?;
    let path = s(&thread["path"]);
    let vars = [
        ("o", &*pr.owner),
        ("r", &*pr.repo),
        ("c", commit),
        ("p", path),
    ];
    let entry = github::graphql(
        "query($o:String!,$r:String!,$c:GitObjectID!,$p:String!){repository(owner:$o,name:$r){object(oid:$c){... on Commit{file(path:$p){mode}}}}}",
        &vars,
    )?;
    // The commit call writes a normal file, which would drop the mark of a script or a link.
    if entry["data"]["repository"]["object"]["file"]["mode"] != 0o100644 {
        return Err("This is a script or a link, so change it in your checkout".into());
    }
    let at = json!({ "headRefOid": commit, "repository": { "name": pr.repo, "owner": { "login": pr.owner } } });
    let file = github::file_text(&at, path)?;
    if file.contains('\u{fffd}') {
        return Err("This file is not plain text".into());
    }
    let new = changed(&file, &change)?;
    let name = path.rsplit('/').next().unwrap_or(path);
    mutate(
        "mutation($i:CreateCommitOnBranchInput!){createCommitOnBranch(input:$i){clientMutationId}}",
        json!({ "i": {
            "branch": { "repositoryNameWithOwner": repo["nameWithOwner"], "branchName": repo["pullRequest"]["headRefName"] },
            "expectedHeadOid": commit,
            "message": { "headline": format!("Apply suggested change to {name}") },
            "fileChanges": { "additions": [{ "path": path, "contents": STANDARD.encode(new) }] },
        } }),
    )?;
    // The change is in by now, so a thread that stays open is not a failure.
    let _ = write::resolve(s(&thread["id"]));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const OID: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    #[test]
    fn reads_the_code_and_the_words() {
        let body = "Shorter?\n\n```suggestion\n  a();\n\n  b();\n```\nthanks";
        assert_eq!(
            suggestion(body),
            Some(("  a();\n\n  b();".into(), "Shorter?\n\nthanks".into()))
        );
        assert_eq!(
            suggestion("```suggestion\r\n```"),
            Some((String::new(), String::new()))
        );
        let longer = "````suggestion\n```js\nx\n```\n````";
        assert_eq!(suggestion(longer).unwrap().0, "```js\nx\n```");
        for none in [
            "```js\nx\n```",
            "```suggestion\nnot closed",
            "```suggestion\na\n```\n```suggestion\nb\n```",
        ] {
            assert_eq!(suggestion(none), None, "{none}");
        }
    }

    #[test]
    fn changes_only_those_lines() {
        let c = |from, to, text: &str| Change {
            from,
            to,
            text: text.into(),
        };
        assert_eq!(
            changed("a\nb\nc\n", &c(2, 2, "x\ny")).unwrap(),
            "a\nx\ny\nc\n"
        );
        assert_eq!(changed("a\nb\nc\n", &c(1, 2, "")).unwrap(), "c\n");
        assert_eq!(
            changed("a\r\nb\r\n", &c(2, 2, "x\ny")).unwrap(),
            "a\r\nx\r\ny\r\n"
        );
        assert_eq!(changed("a\nb", &c(2, 2, "x\ny")).unwrap(), "a\nx\ny");
        assert!(changed("a\n", &c(2, 2, "x")).is_err());
        assert!(changed("a\n", &c(1, 1, "a")).is_err(), "nothing to change");
    }

    fn repo(thread: Value, pr: Value) -> Value {
        let mut t = json!({ "id": "T", "isResolved": false, "isOutdated": false, "diffSide": "RIGHT", "path": "a.ts", "line": 5, "startLine": 4,
            "comments": { "nodes": [{ "id": "C", "body": "```suggestion\nx\n```" }] } });
        let mut p = json!({ "viewerDidAuthor": true, "isCrossRepository": false, "state": "OPEN", "headRefOid": OID });
        for (to, from) in [(&mut t, thread), (&mut p, pr)] {
            for (k, v) in from.as_object().unwrap() {
                to[k] = v.clone();
            }
        }
        p["reviewThreads"] = json!({ "nodes": [t] });
        json!({ "pullRequest": p })
    }

    #[test]
    fn applies_only_what_was_on_screen() {
        let none = || json!({});
        let ok = repo(none(), none());
        let (_, c) = chosen(&ok, "C", OID, "x").unwrap();
        assert_eq!((c.from, c.to), (4, 5));
        assert!(chosen(&ok, "C", OID, "y").unwrap_err().contains("edited"));
        assert!(chosen(&ok, "D", OID, "x").is_err());
        assert!(chosen(&ok, "C", &"b".repeat(40), "x").is_err());
        for t in [
            json!({ "isOutdated": true }),
            json!({ "isResolved": true }),
            json!({ "diffSide": "LEFT" }),
            json!({ "line": null }),
        ] {
            assert!(chosen(&repo(t, none()), "C", OID, "x").is_err());
        }
        for p in [
            json!({ "viewerDidAuthor": false }),
            json!({ "state": "MERGED" }),
            json!({ "isCrossRepository": true }),
        ] {
            assert!(chosen(&repo(none(), p), "C", OID, "x").is_err());
        }
    }

    #[test]
    fn remarks_are_in_order_and_empty_reviews_are_left_out() {
        let by = |who: &str, kind: &str, html: &str| json!({ "id": who, "author": { "__typename": kind, "login": who }, "bodyHTML": html });
        let at = |mut v: Value, field: &str, time: &str| {
            v[field] = time.into();
            v
        };
        let mut approve = at(by("lee", "User", "<p>ok</p>"), "submittedAt", "2026-01-02");
        approve["state"] = "APPROVED".into();
        let mut gone = at(by("x", "User", "<p>later</p>"), "createdAt", "2026-01-03");
        gone["author"] = Value::Null;
        let all = remarks(&json!({
            "comments": { "nodes": [gone, at(by("ci", "Bot", "<p>done</p>"), "createdAt", "2026-01-01")] },
            "reviews": { "nodes": [approve, at(by("kim", "User", ""), "submittedAt", "2026-01-01"), by("me", "User", "<p>pending</p>")] },
        }));
        let said: Vec<_> = all.iter().map(|r| (&*r.who, r.bot, &*r.review)).collect();
        assert_eq!(
            said,
            [
                ("ci", true, ""),
                ("lee", false, "APPROVED"),
                ("ghost", false, "")
            ]
        );
    }

    #[test]
    fn an_empty_comment_is_never_sent() {
        let pr = PrRef {
            owner: "acme".into(),
            repo: "web".into(),
            number: 1,
        };
        assert!(say(&pr, " \n", &[]).is_err());
    }

    #[test]
    fn only_reactions_github_has() {
        assert!(react("x", "PARTY", true).is_err());
    }

    /// `SIFT_PR=owner/repo/1 cargo test read_real_threads -- --ignored --nocapture` only reads.
    #[test]
    #[ignore = "asks GitHub"]
    fn read_real_threads() {
        for pr in std::env::var("SIFT_PR").unwrap().split(',') {
            let pr = PrRef::parse(&format!("sift://pr/{pr}")).unwrap();
            let Talk {
                extras: all,
                remarks,
            } = talk(&pr).unwrap();
            for r in &remarks {
                println!(
                    "{} bot={} {} {} letters, hidden={}",
                    r.who,
                    r.bot,
                    r.review,
                    r.html.len(),
                    r.hidden
                );
            }
            println!("{pr}: {} comments", all.len());
            for e in all
                .iter()
                .filter(|e| e.change.is_some() || !e.reactions.is_empty())
            {
                println!("{e:#?}");
            }
        }
    }
}
