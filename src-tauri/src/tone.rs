//! The file that shows Claude how you write. It stays on this Mac and goes to Claude only with a draft.

use crate::{config::Config, repos};
use serde_json::Value;
use std::{collections::HashSet, fs, path::Path};

const YOURS: &str = "## Your own comments\n";
pub const START: &str = "# How you write review comments\n\nYour AI reads this file each time it drafts a review. Change it as you like.\n\n## Your own comments\n\n## What Claude learnt from your edits\n";
const MOST: usize = 40;

/// Short comments in your own words. A long one, or one with headings or bold openings, was likely not typed by hand.
fn typical(body: &str) -> Option<String> {
    let text = body.split_whitespace().collect::<Vec<_>>().join(" ");
    let n = text.chars().count();
    let typed = !text.starts_with(['*', '#', '<', '|', '!', '>']) && !text.contains("```");
    (typed && (12..=300).contains(&n)).then_some(text)
}

fn pick(prs: &[Value], me: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    prs.iter()
        .flat_map(|p| p["reviewThreads"]["nodes"].as_array().into_iter().flatten())
        .flat_map(|t| t["comments"]["nodes"].as_array().into_iter().flatten())
        .filter(|c| c["author"]["login"].as_str() == Some(me))
        .filter_map(|c| typical(c["body"].as_str().unwrap_or_default()))
        .filter(|c| seen.insert(c.clone()))
        .take(MOST)
        .collect()
}

/// Puts the comments under their heading, and leaves what is already there.
fn add(file: &str, comments: &[String]) -> String {
    let new: String = comments
        .iter()
        .filter(|c| !file.contains(c.as_str()))
        .map(|c| format!("- {c}\n"))
        .collect();
    match file.split_once(YOURS) {
        Some((before, after)) => {
            format!("{before}{YOURS}\n{new}\n{}", after.trim_start_matches('\n'))
        }
        None => format!("{}\n\n{YOURS}\n{new}", file.trim_end()),
    }
}

/// Copies your latest review comments into the file. Gives how many it found.
pub fn learn(file: &Path, config: &Config) -> Result<usize, String> {
    let (me, prs) = repos::latest(
        config,
        "is:pr reviewed-by:@me -author:@me sort:updated-desc",
        "fragment F on PullRequest{updatedAt reviewThreads(first:50){nodes{comments(first:20){nodes{author{login} body}}}}}",
    )?;
    let found = pick(&prs, &me);
    if !found.is_empty() {
        let text = fs::read_to_string(file).map_err(|e| e.to_string())?;
        fs::write(file, add(&text, &found)).map_err(|e| e.to_string())?;
    }
    Ok(found.len())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn takes_only_your_own_short_comments() {
        let c = |who: &str, body: &str| json!({ "author": { "login": who }, "body": body });
        let pr = json!({ "reviewThreads": { "nodes": [{ "comments": { "nodes": [
            c("me", "should we wrap this\nin a try?"), c("lee", "I think so too, yes"), c("me", "ok"),
            c("me", "**Bold.** The implementation is wrong"), c("me", "should we wrap this in a try?"),
        ] } }] } });
        assert_eq!(pick(&[pr], "me"), ["should we wrap this in a try?"]);
    }

    #[test]
    fn keeps_what_the_file_already_says() {
        let once = add(START, &["one more thing here".into()]);
        assert!(once.contains("## Your own comments\n\n- one more thing here\n\n## What Claude"));
        assert_eq!(
            add(&once, &["one more thing here".into()])
                .matches("one more")
                .count(),
            1
        );
        assert!(add("mine", &["a comment".into()]).starts_with("mine\n\n## Your own"));
    }
}
