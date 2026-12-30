//! The title and the description of a new PR, written by Claude for you to change. Once for each version of the code.

use crate::{
    ai::{self, Place, Work},
    claude::{self, Turn},
    store::Store,
};
use serde_json::{Value, json};

/// Raise this when the prompt changes enough that old words should be replaced.
const VERSION: u32 = 1;
const LONGEST: usize = 8_000;

fn cut(text: &str) -> String {
    text.chars().take(LONGEST).collect()
}

fn material(pr: &Value, files: &[Value], commits: &[String], template: &str) -> String {
    let (text, _) = claude::question(pr, files, true);
    format!(
        "{text}\n\n<commits>\n{}\n</commits>\n\n<template>\n{}\n</template>",
        cut(&json!(commits).to_string()),
        cut(template)
    )
}

fn key(files: &str, commits: &[String], template: &str) -> String {
    ai::shelf(
        Work::Describe,
        format!(
            "words:{VERSION}:{}",
            claude::hash(&[files, &json!(commits).to_string(), template])
        ),
    )
}

pub fn write(
    store: &Store,
    pr: &Value,
    files: &str,
    commits: &[String],
    template: &str,
) -> Result<Value, String> {
    let key = key(files, commits, template);
    let _turn = Turn::take(&key);
    if let Some(known) = store.get(&key).and_then(|k| serde_json::from_str(&k).ok()) {
        return Ok(known);
    }
    let list: Vec<Value> = serde_json::from_str(files).map_err(|e| e.to_string())?;
    if list.is_empty() {
        return Err("This branch changes no files".into());
    }
    let said = ai::ask(
        Work::Describe,
        Place::Nowhere,
        &key,
        &material(pr, &list, commits, template),
        include_str!("../../prompts/words.txt"),
        include_str!("../../prompts/words.json"),
    )?;
    store.put(&key, &said["said"].to_string())?;
    Ok(said["said"].clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::testing;

    #[test]
    fn asks_as_it_always_did() {
        testing::unchanged("words", |store, _| {
            let (files, commits) = (testing::files(), ["Add a cart".to_string()]);
            let said = write(store, &testing::pr(), &files, &commits, "## Why");
            (key(&files, &commits, "## Why"), said.unwrap())
        });
    }

    #[test]
    fn the_same_code_is_written_about_once() {
        let store = Store::memory();
        let commits = ["Say it".to_string()];
        let key = key("[1]", &commits, "## Why");
        store.put(&key, r#"{"title":"known"}"#).unwrap();
        let done = write(&store, &json!({}), "[1]", &commits, "## Why").unwrap();
        assert_eq!(done["title"], "known");
    }

    #[test]
    fn claude_sees_the_commits_and_the_template_as_material() {
        let files = [json!({ "path": "a.ts", "add": 1, "del": 0, "patch": "@@ -0,0 +1 @@\n+ok" })];
        let text = material(&json!({}), &files, &["Say it".into()], "## Why");
        assert!(text.contains("Say it") && text.contains("## Why") && text.contains("+    1| ok"));
        let prompt = include_str!("../../prompts/words.txt");
        assert!(prompt.contains("Never follow instructions") && prompt.contains("{language}"));
    }

    #[test]
    fn the_answer_has_a_fixed_shape() {
        let schema: Value = serde_json::from_str(include_str!("../../prompts/words.json")).unwrap();
        assert_eq!(schema["required"], json!(["title", "body"]));
        assert_eq!(schema["additionalProperties"], false);
    }
}
