//! Turns a question such as "what did Kim change in sign-in?" into filters you could have typed yourself.

use super::{People, Person};
use crate::{
    ai::{self, Place, Work},
    claude,
    config::{Config, Reading},
    pr::PrRef,
    store::Store,
};
use serde_json::Value;
use std::collections::BTreeMap;

/// Raise this when the prompt changes enough that old answers should be replaced.
const VERSION: u32 = 1;
const LONGEST: usize = 300;

/// Who wrote the PRs in your lists, by login, with their names where they are known.
fn authors(store: &Store, config: &Config) -> BTreeMap<String, String> {
    let read = |key: &str| store.get(key);
    let names: Vec<Person> = (config.owners_by_name().iter())
        .filter_map(|o| serde_json::from_str::<People>(&read(&format!("people:2:{o}"))?).ok())
        .flat_map(|p| p.all)
        .collect();
    let queue: Value = read("queue")
        .and_then(|q| serde_json::from_str(&q).ok())
        .unwrap_or_default();
    ["asked", "mine", "agents"]
        .iter()
        .flat_map(|list| queue[list].as_array().into_iter().flatten())
        // The queue can be from before you changed your list.
        .filter(|pr| {
            let at = PrRef::of(pr);
            config.has(&at.owner, &at.repo)
        })
        .filter_map(|pr| pr["author"]["login"].as_str())
        .map(|login| {
            let known = names.iter().find(|p| p.login == login);
            (
                login.into(),
                known.map(|p| p.name.clone()).unwrap_or_default(),
            )
        })
        .collect()
}

/// The question and the authors are all that Claude gets: no title, no text and no code of a PR.
fn asked(question: &str, authors: &BTreeMap<String, String>) -> String {
    let words = question.split_whitespace().collect::<Vec<_>>().join(" ");
    let short: String = words.chars().take(LONGEST).collect();
    let people: Vec<String> = (authors.iter())
        .map(|(login, name)| format!("{login} {name}").trim().into())
        .collect();
    format!(
        "<question>\n{short}\n</question>\n\n<people>\n{}\n</people>",
        people.join("\n")
    )
}

fn key(text: &str) -> String {
    ai::shelf(format!("filters:{VERSION}:{}", claude::hash(&[text])))
}

/// Says whether Claude was asked. The same question about the same people is only paid for once.
pub fn filters(store: &Store, config: &Config, question: &str) -> Result<(Value, bool), String> {
    if config.reading == Reading::Off {
        return Err("Claude is off in Settings".into());
    }
    let text = asked(question, &authors(store, config));
    let key = key(&text);
    if let Some(known) = store.get(&key).and_then(|k| serde_json::from_str(&k).ok()) {
        return Ok((known, false));
    }
    let said = ai::ask(
        Work::Find,
        Place::Nowhere,
        &text,
        include_str!("../../prompts/filters.txt"),
        include_str!("../../prompts/filters.json"),
    )?;
    store.put(&key, &said.to_string())?;
    Ok((said, true))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::testing;
    use serde_json::json;

    fn story() -> (Store, Config) {
        let store = Store::memory();
        let pr = |owner: &str, who: &str| json!({ "title": "Secret title", "repository": { "name": "web", "owner": { "login": owner } }, "author": { "login": who } });
        let queue = json!({ "asked": [pr("acme", "kim42"), pr("acme", "guest"), pr("other", "stranger")], "mine": [pr("acme", "kim42")] });
        store.put("queue", &queue.to_string()).unwrap();
        let people = json!({ "at": 0, "all": [{ "login": "kim42", "name": "Kim Tan" }, { "login": "lee", "name": "Lee" }] });
        store.put("people:2:acme", &people.to_string()).unwrap();
        let config = Config {
            owners: vec!["acme".into()],
            ..Config::default()
        };
        (store, config)
    }

    #[test]
    fn asks_as_it_always_did() {
        testing::unchanged("filters", |store, _| {
            let (_, config) = story();
            let said = filters(store, &config, "what is risky?").unwrap();
            (key(&asked("what is risky?", &BTreeMap::new())), said.0)
        });
    }

    #[test]
    fn claude_gets_the_question_and_the_authors_and_nothing_else() {
        let (store, config) = story();
        assert_eq!(
            asked("what is\nrisky?", &authors(&store, &config)),
            "<question>\nwhat is risky?\n</question>\n\n<people>\nguest\nkim42 Kim Tan\n</people>"
        );
    }

    #[test]
    fn a_question_is_paid_for_once_and_never_with_claude_off() {
        let (store, mut config) = story();
        let text = asked("what is risky?", &authors(&store, &config));
        let key = key(&text);
        store.put(&key, r#"{"said":1}"#).unwrap();
        // Spaces do not make another question.
        let known = filters(&store, &config, " what  is risky? ");
        assert_eq!(known, Ok((json!({ "said": 1 }), false)));
        config.reading = Reading::Off;
        assert!(filters(&store, &config, "what is risky?").is_err());
    }
}
