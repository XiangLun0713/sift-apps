//! Everything Sift asks GitHub, through the `gh` login.

use crate::{
    claude,
    config::Config,
    poll::limit,
    pr::PrRef,
    repos, said, since,
    store::Store,
    workers::{Room, Turns},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    collections::{BTreeSet, HashSet},
    io::Write,
    path::PathBuf,
    process::{Command, Output, Stdio},
    sync::{
        Mutex,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
};

pub const PR: &str = "fragment F on PullRequest{id repository{name owner{login} defaultBranchRef{name}} stack{size} number title body url isDraft state createdAt updatedAt author{__typename login} additions deletions changedFiles totalCommentsCount baseRefName headRefName headRefOid isCrossRepository mergeable isInMergeQueue autoMergeRequest{enabledAt} reviewDecision viewerLatestReview{state submittedAt commit{oid}} reviewRequests(first:30){nodes{requestedReviewer{__typename ... on User{login} ... on Team{slug}}}} latestReviews(first:20){nodes{author{__typename login} state commit{oid}}} timelineItems(last:30,itemTypes:[REVIEW_REQUESTED_EVENT,READY_FOR_REVIEW_EVENT]){nodes{__typename ... on ReviewRequestedEvent{createdAt requestedReviewer{... on User{login} ... on Team{slug}}} ... on ReadyForReviewEvent{createdAt}}} commits(last:1){nodes{commit{statusCheckRollup{state}}}} reviewThreads(first:60){nodes{id isResolved path line originalLine diffSide subjectType comments(first:20){nodes{author{__typename login} bodyText createdAt originalCommit{oid}}}}}}";

/// Your own `gh` when you have one, otherwise the one inside the app. Both keep the login in the same place.
/// An app started from Finder or at login does not get the shell's PATH.
pub fn program() -> Result<PathBuf, String> {
    let shipped = std::env::current_exe().map(|sift| sift.with_file_name("gh"));
    ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"]
        .iter()
        .map(PathBuf::from)
        .chain(shipped)
        .find(|p| p.exists())
        .ok_or("gh was not found in the app, /opt/homebrew/bin or /usr/local/bin".into())
}

fn command(args: &[&str]) -> Result<Command, String> {
    let mut command = Command::new(program()?);
    command.args(args);
    Ok(command)
}

fn read(out: Output) -> Result<String, String> {
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
    }
    let error = String::from_utf8_lossy(&out.stderr);
    Err(error
        .lines()
        .find(|l| l.starts_with("gh: "))
        .or(error.lines().next())
        .unwrap_or("gh failed")
        .to_string())
}

pub fn gh(args: &[&str]) -> Result<String, String> {
    read(command(args)?.output().map_err(|e| e.to_string())?)
}

/// Like `gh`, for what a check asks in large numbers. The headers alone say how long to wait once that was too much.
fn asked(args: &[&str]) -> Result<String, String> {
    asked_or(args, |_| false)
}

/// The same, but an answer that is `enough` counts also when `gh` calls it a failure.
fn asked_or(args: &[&str], enough: impl Fn(&str) -> bool) -> Result<String, String> {
    let said = with_head(args)?;
    match said.error {
        Some(e) if !enough(&said.body) => {
            limit::note(&said.head, &e);
            Err(e)
        }
        _ => Ok(said.body),
    }
}

/// An answer with its headers. `gh` calls everything a failure that is not in the 200s, such as "nothing new".
#[derive(Debug, Default)]
pub struct Said {
    pub head: String,
    pub body: String,
    pub error: Option<String>,
}

pub fn with_head(args: &[&str]) -> Result<Said, String> {
    let mut command = command(args)?;
    let out = command.arg("--include").output();
    let out = out.map_err(|e| e.to_string())?;
    let all = String::from_utf8_lossy(&out.stdout).into_owned();
    let (head, body) = headed(&all);
    Ok(Said {
        head: head.into(),
        body: body.into(),
        error: read(out).err(),
    })
}

/// Everything GitHub still has was answered, and the rest was deleted.
fn only_gone(body: &str) -> bool {
    let answer: Value = serde_json::from_str(body).unwrap_or_default();
    answer["data"]["nodes"].is_array()
        && (answer["errors"].as_array())
            .is_some_and(|all| all.iter().all(|e| e["type"] == "NOT_FOUND"))
}

/// The headers and the answer. `gh` puts an empty line between them.
fn headed(said: &str) -> (&str, &str) {
    said.split_once("\r\n\r\n").unwrap_or(("", said))
}

/// A picture for a comment or a description, which shows it as `![…](./name)`.
#[derive(Deserialize)]
pub struct Image {
    name: String,
    /// Base64.
    data: String,
}

/// Names come from the interface, but they become files, so only the plain ones it makes are taken.
fn is_picture(name: &str) -> bool {
    name.split_once('.').is_some_and(|(stem, ext)| {
        let number = stem.strip_prefix("image-").unwrap_or_default();
        !number.is_empty()
            && number.len() < 4
            && number.bytes().all(|b| b.is_ascii_digit())
            && ["png", "jpg", "gif", "webp", "mp4", "mov"].contains(&ext)
    })
}

/// Sends text with pictures through `gh`, the only way GitHub offers to upload them. `verb` is `comment` or
/// `edit`. Gives a warning when the text was saved but a picture was not.
pub fn with_pictures(
    pr: &PrRef,
    verb: &str,
    text: &str,
    images: &[Image],
) -> Result<String, String> {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    if images.iter().any(|i| !is_picture(&i.name)) {
        return Err("This picture has an unusual name".into());
    }
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let folder = std::env::temp_dir().join(format!("sift-pictures-{}-{n}", std::process::id()));
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let done = upload(pr, verb, text, images, &folder);
    let _ = std::fs::remove_dir_all(&folder);
    done
}

fn upload(
    pr: &PrRef,
    verb: &str,
    text: &str,
    images: &[Image],
    folder: &std::path::Path,
) -> Result<String, String> {
    std::fs::write(folder.join("body.md"), text).map_err(|e| e.to_string())?;
    let mut args = vec![
        "pr".to_string(),
        verb.into(),
        pr.number.to_string(),
        "--repo".into(),
        format!("{}/{}", pr.owner, pr.repo),
        "--body-file".into(),
        "body.md".into(),
    ];
    for i in images {
        let bytes = STANDARD
            .decode(&i.data)
            .map_err(|_| "The picture could not be read")?;
        std::fs::write(folder.join(&i.name), bytes).map_err(|e| e.to_string())?;
        args.extend(["--attach".into(), format!("./{}", i.name)]);
    }
    let mut run = command(&args.iter().map(String::as_str).collect::<Vec<_>>())?;
    let out = run
        .current_dir(folder)
        .output()
        .map_err(|e| e.to_string())?;
    // It prints the address once the text is saved, even when a picture then fails.
    let saved = String::from_utf8_lossy(&out.stdout).contains("https://");
    match read(out) {
        Err(e) if saved => Ok(format!("The text was saved, but not every picture: {e}")),
        done => done.map(|_| String::new()),
    }
}

pub fn send(args: &[&str], body: &Value) -> Result<(), String> {
    answer(args, body).map(|_| ())
}

/// Text goes in through stdin, so nothing a person typed becomes an argument.
pub fn answer(args: &[&str], body: &Value) -> Result<String, String> {
    let mut child = command(args)?
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    child
        .stdin
        .take()
        .unwrap()
        .write_all(body.to_string().as_bytes())
        .map_err(|e| e.to_string())?;
    read(child.wait_with_output().map_err(|e| e.to_string())?)
}

pub fn graphql(query: &str, vars: &[(&str, &str)]) -> Result<Value, String> {
    graphql_or(query, vars, |_| false)
}

fn graphql_or(
    query: &str,
    vars: &[(&str, &str)],
    enough: impl Fn(&str) -> bool,
) -> Result<Value, String> {
    let mut args = vec![
        "api".to_string(),
        "graphql".into(),
        "-f".into(),
        format!("query={query}"),
    ];
    for (k, v) in vars {
        args.extend([
            if *k == "n" { "-F" } else { "-f" }.into(),
            format!("{k}={v}"),
        ]);
    }
    let out = asked_or(&args.iter().map(String::as_str).collect::<Vec<_>>(), enough)?;
    serde_json::from_str(&out).map_err(|e| e.to_string())
}

/// `fields` of each of these, in their order. One that was deleted since its id was read is null.
pub fn by_id(ids: &[String], fields: &str) -> Result<Value, String> {
    let query = format!("query($ids:[ID!]!){{nodes(ids:$ids){{{fields}}}}}");
    let vars: Vec<(&str, &str)> = ids.iter().map(|id| ("ids[]", &**id)).collect();
    Ok(graphql_or(&query, &vars, only_gone)?["data"]["nodes"].take())
}

/// Only the first page of a search.
pub fn latest(what: &str, fields: &str) -> Result<(String, Vec<Value>), String> {
    let query = format!(
        "query($q:String!){{viewer{{login}} search(query:$q,type:ISSUE,first:30){{nodes{{...F}}}}}} {fields}"
    );
    let page = graphql(&query, &[("q", what)])?;
    let nodes = page["data"]["search"]["nodes"].as_array();
    Ok((
        s(&page["data"]["viewer"]["login"]).into(),
        nodes.cloned().unwrap_or_default(),
    ))
}

/// `fields` is a fragment `F` on PullRequest.
pub fn search(what: &str, fields: &str) -> Result<(String, Vec<Value>), String> {
    let query = format!(
        "query($q:String!,$c:String){{viewer{{login}} search(query:$q,type:ISSUE,first:30,after:$c){{pageInfo{{hasNextPage endCursor}} nodes{{...F}}}}}} {fields}"
    );
    let (mut all, mut after) = (Vec::new(), None::<String>);
    loop {
        let mut vars = vec![("q", what)];
        if let Some(c) = &after {
            vars.push(("c", c));
        }
        let page = graphql(&query, &vars)?;
        let found = &page["data"]["search"];
        all.extend(found["nodes"].as_array().cloned().unwrap_or_default());
        after = found["pageInfo"]["endCursor"].as_str().map(str::to_string);
        if found["pageInfo"]["hasNextPage"] != true || after.is_none() {
            return Ok((
                page["data"]["viewer"]["login"]
                    .as_str()
                    .unwrap_or_default()
                    .into(),
                all,
            ));
        }
    }
}

fn files_key(pr: &Value) -> String {
    format!(
        "files:{}/{}#{}@{}",
        s(&pr["repository"]["owner"]["login"]),
        s(&pr["repository"]["name"]),
        pr["number"],
        s(&pr["headRefOid"])
    ) + &into(pr["number"].as_u64(), s(&pr["baseRefName"]))
}

/// A branch without a PR can still go anywhere, and holds other changes for each target.
fn into(number: Option<u64>, base: &str) -> String {
    match number {
        Some(0) => format!(" into {base}"),
        _ => String::new(),
    }
}

/// The files of a branch without a PR, as they would go into `base`.
pub fn files_key_into(at: &PrRef, commit: &str, base: &str) -> String {
    files_key_of(at, commit) + &into(Some(0), base)
}

/// The same name for a PR that is known by its parts.
pub fn files_key_of(pr: &PrRef, commit: &str) -> String {
    format!("files:{}/{}#{}@{commit}", pr.owner, pr.repo, pr.number)
}

/// The other way round. A branch without a PR has the number 0, and is no PR.
pub fn from_files_key(key: &str) -> Option<(PrRef, String)> {
    let (name, commit) = key.strip_prefix("files:")?.split_once('@')?;
    let (repo, number) = name.split_once('#')?;
    let (owner, repo) = repo.split_once('/')?;
    let pr = PrRef {
        owner: owner.into(),
        repo: repo.into(),
        number: number.parse().ok().filter(|n| *n > 0)?,
    };
    Some((pr, commit.into()))
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

/// The branch that the kept files were read against. It stands beside them, because an older Sift and the plugins find
/// the files by PR and commit alone.
fn base_key(files: &str) -> String {
    files.replacen("files:", "into:", 1)
}

/// Whether the kept files are of another target. A PR can get a new one without a push, and then shows other changes.
/// Files of an older Sift do not say.
fn moved(store: &Store, pr: &Value, files: &str) -> bool {
    let into = pr["baseRefName"].as_str();
    into.is_some_and(|now| store.get(&base_key(files)).is_some_and(|was| was != now))
}

/// The files as last fetched. It never asks GitHub.
pub fn known_files(store: &Store, pr: &Value) -> Option<String> {
    let key = files_key(pr);
    (!moved(store, pr, &key)).then(|| store.get(&key))?
}

/// The files last kept for an earlier commit. `files_at` is the one that says what you reviewed.
pub fn known_files_at(store: &Store, pr: &Value, oid: &str) -> Option<String> {
    store.get(&files_key(&at(pr, oid)))
}

/// Noted once a commit showed other changes than before. Nobody can tell then which of them you reviewed.
fn mixed_key(files: &str) -> String {
    files.replacen("files:", "mixed:", 1)
}

fn at(pr: &Value, oid: &str) -> Value {
    let mut then = pr.clone();
    then["headRefOid"] = oid.into();
    then
}

fn code_key(files: &str) -> String {
    files.replacen("files:", "code:", 1)
}

/// The hash of the stored diff, worked out once. A diff can be 400 KB, and the list needs only this.
pub fn known_code(store: &Store, pr: &Value) -> Option<String> {
    let files = files_key(pr);
    if moved(store, pr, &files) {
        return None;
    }
    let key = code_key(&files);
    if let Some(known) = store.get(&key) {
        store.in_use(&files);
        return Some(known);
    }
    let code = claude::hash(&[&store.get(&files)?]);
    let _ = store.put(&key, &code);
    Some(code)
}

/// Every changed file with its whole patch, kept per commit and target so a PR is fetched again only after one of them changed.
pub fn files(store: &Store, pr: &Value) -> Result<String, String> {
    files_or(store, pr, || fetch(pr))
}

fn files_or(
    store: &Store,
    pr: &Value,
    fetch: impl Fn() -> Result<String, String>,
) -> Result<String, String> {
    let key = files_key(pr);
    // Without the target beside them, the files can be of any. A branch without a PR has it in its key.
    let known = || {
        let sure = pr["number"] == 0
            || store.get(&base_key(&key)).as_deref() == Some(s(&pr["baseRefName"]));
        sure.then(|| store.get(&key))?
    };
    if let Some(known) = known() {
        // Needed only after a push, and that can be long from now.
        store.in_use(&mixed_key(&key));
        return Ok(known);
    }
    // On a first start a check and the window both want the same ones. The second gets what the first was given.
    static UNDER_WAY: Turns = Turns::new();
    let _turn = UNDER_WAY.of(&key);
    // The window asks for every PR of the list at once.
    static ROOM: Room = Room::of(8);
    let _seat = ROOM.enter();
    // It may have come while this waited.
    if let Some(known) = known() {
        return Ok(known);
    }
    let text = fetch()?;
    if store.get(&key).is_some_and(|was| was != text) {
        store.put(&mixed_key(&key), "1")?;
    }
    store.put(&key, &text)?;
    store.put(&code_key(&key), &claude::hash(&[&text]))?;
    // Last, so that files count as those of a target only once all is kept.
    store.put(&base_key(&key), s(&pr["baseRefName"]))?;
    Ok(text)
}

fn fetch(pr: &Value) -> Result<String, String> {
    let mut all: Vec<Value> = Vec::new();
    let pages = pr["changedFiles"]
        .as_u64()
        .unwrap_or(1)
        .div_ceil(100)
        .clamp(1, 30);
    for page in 1..=pages {
        let url = format!(
            "repos/{}/{}/pulls/{}/files?per_page=100&page={page}",
            s(&pr["repository"]["owner"]["login"]),
            s(&pr["repository"]["name"]),
            pr["number"]
        );
        let out = asked(&[
            "api",
            &url,
            "--jq",
            "[.[]|{path:.filename,status,add:.additions,del:.deletions,patch}]",
        ])?;
        all.extend(serde_json::from_str::<Vec<Value>>(&out).map_err(|e| e.to_string())?);
    }
    Ok(Value::Array(all).to_string())
}

/// A branch name may hold characters that mean something in a URL.
pub fn encode(name: &str) -> String {
    name.bytes()
        .map(|b| match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'/' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// A whole file as it is at the PR's newest commit, to show lines around the changes.
pub fn file_text(pr: &Value, path: &str) -> Result<String, String> {
    let oid = s(&pr["headRefOid"]);
    if !is_commit(oid)
        || path
            .split('/')
            .any(|p| p.is_empty() || p == "." || p == "..")
    {
        return Err("This is not a file of the PR".into());
    }
    let url = format!(
        "repos/{}/{}/contents/{}?ref={oid}",
        s(&pr["repository"]["owner"]["login"]),
        s(&pr["repository"]["name"]),
        encode(path)
    );
    gh(&["api", &url, "-H", "Accept: application/vnd.github.raw+json"])
}

pub fn is_commit(oid: &str) -> bool {
    oid.len() >= 40 && oid.chars().all(|c| c.is_ascii_hexdigit())
}

/// Everything people and bots have already said on a PR, so a draft does not say it again.
pub fn talk(pr: &Value) -> Result<String, String> {
    const LIMIT: usize = 40_000;
    let mut lines: Vec<String> = Vec::new();
    for t in pr["reviewThreads"]["nodes"]
        .as_array()
        .into_iter()
        .flatten()
    {
        for c in t["comments"]["nodes"].as_array().into_iter().flatten() {
            let (who, at) = (s(&c["author"]["login"]), &t["line"]);
            lines.push(format!(
                "{who} on {}:{at}: {}",
                s(&t["path"]),
                s(&c["bodyText"])
            ));
        }
    }
    let base = format!(
        "repos/{}/{}",
        s(&pr["repository"]["owner"]["login"]),
        s(&pr["repository"]["name"])
    );
    for url in [
        format!("{base}/issues/{}/comments?per_page=100", pr["number"]),
        format!("{base}/pulls/{}/reviews?per_page=100", pr["number"]),
    ] {
        let said = gh(&[
            "api",
            &url,
            "--jq",
            "[.[]|select(.body!=\"\")|\"\\(.user.login): \\(.body)\"]",
        ])?;
        lines.extend(serde_json::from_str::<Vec<String>>(&said).map_err(|e| e.to_string())?);
    }
    Ok(lines.join("\n\n").chars().take(LIMIT).collect())
}

/// The PR's own changes as they were at an earlier commit.
pub fn files_at(store: &Store, pr: &Value, oid: &str) -> Result<String, String> {
    if !is_commit(oid) {
        return Err("This is not a commit".into());
    }
    let files = files_key(&at(pr, oid));
    if store.get(&mixed_key(&files)).is_some() {
        return Err("This commit went into more than one branch".into());
    }
    // Kept from when that commit was the newest, which is exact even if the base has changed since.
    if let Some(known) = store.get(&files) {
        return Ok(known);
    }
    let key = files.replacen("files:", "past:", 1);
    if let Some(known) = store.get(&key) {
        return Ok(known);
    }
    let url = format!(
        "repos/{}/{}/compare/{}...{oid}",
        s(&pr["repository"]["owner"]["login"]),
        s(&pr["repository"]["name"]),
        encode(s(&pr["baseRefName"]))
    );
    let out = gh(&[
        "api",
        &url,
        "--jq",
        "[.files[]|{path:.filename,status,add:.additions,del:.deletions,patch}]",
    ])?;
    let all: Vec<Value> = serde_json::from_str(&out).map_err(|e| e.to_string())?;
    // GitHub stops at 300 files here and does not say so.
    if all.len() >= 300 {
        return Err("Too many files to compare".into());
    }
    let text = Value::Array(all).to_string();
    store.put(&key, &text)?;
    Ok(text)
}

/// A PR you have reviewed and nobody asked you about again, but which needs you: your review was dismissed
/// by newer code, or someone answered you in an open thread.
fn needs_you_again(pr: &Value, me: &str) -> bool {
    let last = &pr["viewerLatestReview"];
    if last["state"] == "DISMISSED" && last["commit"]["oid"] != pr["headRefOid"] {
        return true;
    }
    let threads = pr["reviewThreads"]["nodes"].as_array();
    threads
        .into_iter()
        .flatten()
        .filter(|t| t["isResolved"] == false)
        .any(|t| {
            let said = t["comments"]["nodes"].as_array();
            let who: Vec<&Value> = said.into_iter().flatten().map(|c| &c["author"]).collect();
            who.iter().any(|a| a["login"] == me)
                && who
                    .last()
                    .is_some_and(|a| a["login"] != me && a["__typename"] != "Bot")
        })
}

/// PRs that a bot opened and gave to you. One that also waits for your review is in the queue already.
fn opened_for_you(found: Vec<Value>, asked: &[Value]) -> Vec<Value> {
    let queued: HashSet<&str> = asked.iter().map(|p| s(&p["url"])).collect();
    (found.into_iter())
        .filter(|p| p["author"]["__typename"] == "Bot" && !queued.contains(s(&p["url"])))
        .collect()
}

/// The stored list, unless Sift quit before its files were there. Then PRs with news since your review are not in it.
pub fn whole(store: &Store) -> Option<String> {
    let text = store.get("queue")?;
    let doc: Value = serde_json::from_str(&text).ok()?;
    (doc["half"] != true).then_some(text)
}

/// With nothing to show yet, the PRs go to the window before their files, which take most of the time.
/// Later the list from before stays until the new one is whole, so that no PR loses its risk for a moment.
fn name_first(store: &Store, me: &str, asked: &[Value], mine: &[Value], agents: &[Value]) -> bool {
    if whole(store).is_some() {
        return false;
    }
    let doc = json!({ "me": me, "asked": asked, "mine": mine, "agents": agents, "failed": [], "half": true });
    store.put("queue", &doc.to_string()).is_ok()
}

/// Marks the PRs with news since your review. Of those after the first `sure`, the others stay away.
fn come_back(asked: Vec<Value>, sure: usize, news: &BTreeSet<usize>) -> Vec<Value> {
    (asked.into_iter().enumerate())
        .filter(|(i, _)| *i < sure || news.contains(i))
        .map(|(i, mut pr)| {
            if news.contains(&i) {
                pr["changedSince"] = true.into();
            }
            pr
        })
        .collect()
}

/// Reads the queue and your own PRs, then the files of every PR that is new or was pushed to.
/// Only in the repositories you allow.
///
/// `named` is called on a first start, once the PRs are in the store without their files.
pub fn sync(
    store: &Store,
    config: &Config,
    now: u64,
    named: impl FnOnce(),
) -> Result<String, String> {
    let base = "is:pr is:open archived:false";
    let fields = said::without();
    let search = |what: &str| repos::search(config, &format!("{base} {what}"), &fields);
    let (asked, mine, before, agents) = thread::scope(|t| {
        let asked = t.spawn(|| search("review-requested:@me"));
        let mine = t.spawn(|| search("author:@me"));
        let before = t.spawn(|| search("reviewed-by:@me -author:@me -review-requested:@me"));
        let agents = t.spawn(|| search("assignee:@me -author:@me"));
        (
            asked.join().unwrap(),
            mine.join().unwrap(),
            before.join().unwrap(),
            agents.join().unwrap(),
        )
    });
    let ((me, mut asked), (_, mut mine)) = (asked?, mine?);
    let (mut before, mut agents) = (before?.1, agents?.1);
    let lists = [&mut asked, &mut mine, &mut before, &mut agents];
    let mut all: Vec<&mut Value> = lists.into_iter().flatten().collect();
    said::fill(store, &mut all, now, said::ask)?;
    let (again, rest): (Vec<Value>, Vec<Value>) =
        (before.into_iter()).partition(|p| needs_you_again(p, &me));
    asked.extend(again);
    // These come back only when the author's own code changed, which takes their files to tell.
    let sure = asked.len();
    asked.extend(rest.into_iter().filter(|p| since::reviewed(p).is_some()));
    let heads = since::heads(store);
    let agents = opened_for_you(agents, &asked[..sure]);
    if name_first(store, &me, &asked[..sure], &mine, &agents) {
        named();
    }
    let all: Vec<&Value> = asked.iter().chain(&mine).chain(&agents).collect();
    let (next, failed) = (AtomicUsize::new(0), Mutex::new(Vec::new()));
    let news = Mutex::new(BTreeSet::new());
    thread::scope(|t| {
        for _ in 0..6 {
            t.spawn(|| {
                loop {
                    let i = next.fetch_add(1, Ordering::Relaxed);
                    let Some(pr) = all.get(i) else { break };
                    match files(store, pr) {
                        Ok(now) => {
                            since::keep_answers(store, pr, &now, heads.get(&claude::name(pr)));
                            if i < asked.len() && since::changed(store, pr, &now) {
                                news.lock().unwrap().insert(i);
                            }
                        }
                        Err(e) => {
                            let what = format!("#{}: {e}", pr["number"]);
                            failed.lock().unwrap().push(what);
                        }
                    }
                }
            });
        }
    });
    let failed = failed.into_inner().unwrap();
    let asked = come_back(asked, sure, &news.into_inner().unwrap());
    // Only now, because a PR that stays away from the queue must still be among yours.
    let agents = opened_for_you(agents, &asked);
    let doc = json!({ "me": me, "asked": asked, "mine": mine, "agents": agents, "failed": failed })
        .to_string();
    store.put("queue", &doc)?;
    Ok(doc)
}

/// A private repository on a free plan has no rules, and GitHub answers with an offer to upgrade.
fn rules_from(answer: Result<String, String>) -> Result<Value, String> {
    match answer {
        Ok(text) => serde_json::from_str(&text).map_err(|e| e.to_string()),
        Err(e) if e.contains("Upgrade to GitHub") => Ok(json!([])),
        Err(e) => Err(e),
    }
}

/// The rules that apply to a branch, which anyone who can read the repository may see.
pub fn rules(pr: &PrRef, branch: &str) -> Result<Value, String> {
    // Here a slash would end the branch name.
    let branch = encode(branch).replace('/', "%2F");
    let url = format!("repos/{}/{}/rules/branches/{branch}", pr.owner, pr.repo);
    rules_from(gh(&["api", &url]))
}

/// Any PR, in the queue or not.
pub fn one(pr: &PrRef) -> Result<Value, String> {
    let query = format!(
        "query($o:String!,$r:String!,$n:Int!){{repository(owner:$o,name:$r){{pullRequest(number:$n){{...F}}}}}} {PR}"
    );
    let mut found = graphql(
        &query,
        &[
            ("o", &pr.owner),
            ("r", &pr.repo),
            ("n", &pr.number.to_string()),
        ],
    )?;
    Ok(found["data"]["repository"]["pullRequest"].take())
}

fn description_key(pr: &PrRef) -> String {
    format!("description:{pr}")
}

pub fn known_description(store: &Store, pr: &PrRef) -> Option<String> {
    store.get(&description_key(pr))
}

/// GitHub's own rendering. The text is kept, but its image links are signed and run out within minutes,
/// so the interface shows the kept text at once and asks for this again.
pub fn description(store: &Store, pr: &PrRef) -> Result<String, String> {
    let url = format!("repos/{}/{}/pulls/{}", pr.owner, pr.repo, pr.number);
    let html = gh(&[
        "api",
        &url,
        "-H",
        "Accept: application/vnd.github.html+json",
        "--jq",
        ".body_html // \"\"",
    ])?;
    store.put(&description_key(pr), &html)?;
    Ok(html)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn headers_are_taken_off_an_answer_that_has_them() {
        let said = "HTTP/2.0 200 OK\nRetry-After: 60\r\nX: 1\r\n\r\n{\"a\":\"\\r\\n\"}\r\n\r\n";
        let (head, body) = headed(said);
        assert!(head.ends_with("X: 1") && body.starts_with("{\"a\"") && body.ends_with("\r\n\r\n"));
        assert_eq!(headed("[]"), ("", "[]"));
    }

    #[test]
    fn a_deleted_comment_does_not_fail_a_check_but_every_other_error_does() {
        let said = |nodes: Value, kind: &str| {
            json!({ "data": { "nodes": nodes }, "errors": [{ "type": "NOT_FOUND" }, { "type": kind }] })
                .to_string()
        };
        assert!(only_gone(&said(json!([{ "id": "T1" }, null]), "NOT_FOUND")));
        assert!(!only_gone(&said(json!([null]), "RATE_LIMITED")));
        assert!(!only_gone(&said(Value::Null, "NOT_FOUND")));
        assert!(!only_gone(r#"{"data":{"nodes":[]}}"#));
        assert!(!only_gone("offline"));
    }

    #[test]
    fn a_plan_without_rules_has_none_but_other_failures_stay() {
        let no = "gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)";
        assert_eq!(rules_from(Err(no.into())), Ok(json!([])));
        assert!(rules_from(Err("gh: Not Found (HTTP 404)".into())).is_err());
        assert_eq!(
            rules_from(Ok(r#"[{"type":"a"}]"#.into())),
            Ok(json!([{ "type": "a" }]))
        );
    }

    #[test]
    fn a_new_target_branch_brings_new_files_without_a_push() {
        let store = Store::memory();
        let pr = |base: &str| {
            json!({ "repository": { "name": "web", "owner": { "login": "acme" } },
                "number": 7, "headRefOid": "b", "baseRefName": base })
        };
        let read =
            |base: &str, text: &str| files_or(&store, &pr(base), || Ok(text.into())).unwrap();
        let hash = |text: &str| Some(claude::hash(&[text]));
        // An older Sift did not say what they were read against, so they are read once more.
        store.put("files:acme/web#7@b", "[0]").unwrap();
        assert_eq!(known_code(&store, &pr("side")), hash("[0]"));
        assert_eq!(read("side", "[1]"), "[1]");
        assert_eq!(read("side", "not asked"), "[1]");
        assert_eq!(known_code(&store, &pr("side")), hash("[1]"));
        // Until they are read again, nothing old stands for the new target.
        assert_eq!(known_files(&store, &pr("main")), None);
        assert_eq!(known_code(&store, &pr("main")), None);
        assert!(files_or(&store, &pr("main"), || Err("offline".into())).is_err());
        assert_eq!(read("main", "[1,2]"), "[1,2]");
        assert_eq!(known_files(&store, &pr("main")).as_deref(), Some("[1,2]"));
        assert_eq!(known_code(&store, &pr("main")), hash("[1,2]"));
    }

    #[test]
    fn what_you_reviewed_is_unknown_once_the_same_commit_showed_other_changes() {
        let store = Store::memory();
        let (old, new) = ("a".repeat(40), "b".repeat(40));
        let pr = |head: &str, base: &str| {
            json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": 7,
                "headRefOid": head, "baseRefName": base,
                "viewerLatestReview": { "state": "COMMENTED", "commit": { "oid": old } } })
        };
        let read = |base: &str, text: &str| {
            files_or(&store, &pr(&old, base), || Ok(text.into())).unwrap();
        };
        let pushed = pr(&new, "main");
        read("side", "[1]");
        // Another target with the same changes takes nothing away.
        read("next", "[1]");
        assert_eq!(files_at(&store, &pushed, &old).as_deref(), Ok("[1]"));
        assert!(!crate::since::changed(&store, &pushed, "[1]"));
        // You may have seen only the first, so the second is never taken for what you reviewed.
        read("main", "[1,2]");
        // A PR can stay open for longer than Sift keeps what nobody reads.
        store.keep_what_is_used();
        store
            .db()
            .execute("update doc set used = unixepoch() - 40 * 86400", [])
            .unwrap();
        read("main", "not asked");
        store.keep_what_is_used();
        store.forget_older_than(30);
        assert!(files_at(&store, &pushed, &old).is_err());
        assert!(crate::since::changed(&store, &pushed, "[1,2]"));
    }

    #[test]
    fn an_earlier_version_comes_from_what_was_kept() {
        let store = Store::memory();
        let oid = "a".repeat(40);
        let pr = json!({ "repository": { "name": "web", "owner": { "login": "acme" } }, "number": 7, "headRefOid": "b" });
        store.put(&format!("files:acme/web#7@{oid}"), "[]").unwrap();
        assert_eq!(files_at(&store, &pr, &oid).as_deref(), Ok("[]"));
        assert!(files_at(&store, &pr, "main?x=1").is_err());
    }

    #[test]
    fn a_review_names_its_commit_and_the_list_costs_no_more_for_it() {
        assert!(PR.contains(
            "latestReviews(first:20){nodes{author{__typename login} state commit{oid}}}"
        ));
        // GitHub counts lists within a question, not single things such as a commit. One more list would be asked
        // about for every PR.
        assert_eq!(
            PR.matches("(first:").count() + PR.matches("(last:").count(),
            6
        );
    }

    #[test]
    fn a_pr_comes_back_when_your_review_was_dismissed_or_you_were_answered() {
        let by =
            |login: &str, kind: &str| json!({ "author": { "__typename": kind, "login": login } });
        let (me, lee, bot) = (by("me", "User"), by("lee", "User"), by("ci", "Bot"));
        let pr = |state: &str, oid: &str, resolved: bool, said: Vec<Value>| {
            json!({ "headRefOid": "new", "viewerLatestReview": { "state": state, "commit": { "oid": oid } },
                "reviewThreads": { "nodes": [{ "isResolved": resolved, "comments": { "nodes": said } }] } })
        };
        let needs = |p: Value| needs_you_again(&p, "me");
        assert!(needs(pr("DISMISSED", "old", true, vec![])));
        assert!(!needs(pr("DISMISSED", "new", true, vec![])));
        assert!(!needs(pr("APPROVED", "old", true, vec![])));
        assert!(needs(pr(
            "COMMENTED",
            "old",
            false,
            vec![me.clone(), lee.clone()]
        )));
        assert!(!needs(pr(
            "COMMENTED",
            "old",
            true,
            vec![me.clone(), lee.clone()]
        )));
        assert!(!needs(pr(
            "COMMENTED",
            "old",
            false,
            vec![lee.clone(), me.clone()]
        )));
        assert!(!needs(pr("COMMENTED", "old", false, vec![me, bot])));
        assert!(!needs(pr("COMMENTED", "old", false, vec![lee])));
    }

    #[test]
    fn only_a_bot_opens_a_pr_for_you_and_none_is_listed_twice() {
        let pr = |n: u64, kind: &str| json!({ "url": format!("u/{n}"), "author": { "__typename": kind } });
        let found = vec![pr(1, "Bot"), pr(2, "User"), pr(3, "Bot")];
        assert_eq!(opened_for_you(found, &[pr(3, "Bot")]), [pr(1, "Bot")]);
    }

    #[test]
    fn only_a_first_start_names_the_prs_before_their_files_are_there() {
        let s = Store::memory();
        let pr = |n: u64| json!({ "number": n });
        assert!(name_first(&s, "robin", &[pr(1)], &[pr(2)], &[pr(3)]));
        let shown = || serde_json::from_str::<Value>(&s.get("queue").unwrap()).unwrap();
        let first = json!({ "me": "robin", "asked": [pr(1)], "mine": [pr(2)], "agents": [pr(3)], "failed": [], "half": true });
        assert_eq!(shown(), first);
        // Sift quit before the files came, so the next start is a first one again.
        assert_eq!(whole(&s), None);
        assert!(name_first(&s, "robin", &[pr(1)], &[pr(2)], &[pr(3)]));
        let first = json!({ "asked": [pr(1)], "failed": [] });
        s.put("queue", &first.to_string()).unwrap();
        // The list you look at stays until the next one is whole.
        assert!(!name_first(&s, "robin", &[pr(4)], &[], &[]));
        assert_eq!(shown(), first);
    }

    #[test]
    fn a_pr_you_commented_on_comes_back_with_news_only() {
        let pr = |n: u64| json!({ "number": n });
        let back = come_back(vec![pr(1), pr(2), pr(3), pr(4)], 2, &BTreeSet::from([1, 3]));
        let new = |n: u64| json!({ "number": n, "changedSince": true });
        assert_eq!(back, [pr(1), new(2), new(4)]);
    }

    #[test]
    fn pictures_have_only_the_names_sift_gives() {
        for name in ["image-1.png", "image-12.mov"] {
            assert!(is_picture(name), "{name}");
        }
        for name in [
            "../image-1.png",
            "image-1.sh",
            "image-.png",
            "image-1.png#x",
            "body.md",
            "image-1/2.png",
            "",
        ] {
            assert!(!is_picture(name), "{name}");
        }
    }

    #[test]
    fn a_path_cannot_leave_the_repository() {
        let pr = json!({ "headRefOid": "a".repeat(40) });
        for path in ["../../x", "a//b", "", "/etc"] {
            assert!(file_text(&pr, path).is_err(), "{path}");
        }
    }

    #[test]
    fn branch_names_are_safe_in_a_url() {
        assert_eq!(encode("feat/a-1_b.c"), "feat/a-1_b.c");
        assert_eq!(encode("fix#1?&é"), "fix%231%3F%26%C3%A9");
    }
}
