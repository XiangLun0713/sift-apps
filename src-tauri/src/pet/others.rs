//! The pets that go out beside the first one, and what each of them tells. A pet is data only, and what the windows get
//! is checked here once more.

use serde::Deserialize;
use serde_json::Value;
use std::sync::LazyLock;

/// How many can be out together. The interface reads the same file.
pub fn most() -> usize {
    static MOST: LazyLock<usize> = LazyLock::new(|| {
        let file: Value = serde_json::from_str(include_str!("../../../src/pet/most.json"))
            .expect("most.json is JSON");
        file["pets"].as_u64().expect("most.json has a number") as usize
    });
    *MOST
}
/// Longer than the longest drawing.
const LONGEST: usize = 500;

/// All that there is to know about a pet. Anything else in it is refused.
#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
#[allow(dead_code, reason = "read only to see that it is there")]
enum Look {
    Parts {
        id: u64,
        name: String,
        style: Option<String>,
        body: String,
        mark: String,
        ears: String,
        tail: String,
        coat: String,
        eyes: String,
        wear: String,
    },
    Drawn {
        id: u64,
        name: String,
        style: Option<String>,
        cells: String,
    },
}

/// What one pet has for you: numbers and words of Sift, and nothing about a PR.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
#[allow(dead_code, reason = "read only to see that it is there")]
struct Tells {
    job: Job,
    count: u32,
    sign: Option<Sign>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
#[allow(dead_code, reason = "read only to see that it is there")]
struct Sign {
    about: Job,
    count: u32,
    is: Is,
}
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Job {
    All,
    Reviews,
    Own,
    Clashes,
    None,
}
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Is {
    Plain,
    Bad,
    Good,
}

/// Refuses a pet that brings too many others, or something that is no pet.
pub fn check(pet: &Value) -> Result<(), String> {
    let wrong = || "These pets can't go out together".to_string();
    if let Some(tells) = pet.get("tells") {
        let each = Vec::<Tells>::deserialize(tells).map_err(|_| wrong())?;
        if each.len() > most() {
            return Err(wrong());
        }
    }
    let Some(others) = pet.get("others") else {
        return Ok(());
    };
    let others = others.as_array().ok_or_else(wrong)?;
    let is_pet = |one: &Value| {
        let short = |v: &Value| v.as_str().is_none_or(|text| text.len() <= LONGEST);
        one.as_object().is_some_and(|o| o.values().all(short)) && Look::deserialize(one).is_ok()
    };
    if others.len() >= most() || !others.iter().all(is_pet) {
        return Err(wrong());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn cat() -> Value {
        json!({ "id": 1, "name": "Kopi", "kind": "parts", "body": "#f0b445", "mark": "#fff1cf",
            "ears": "cat", "tail": "curl", "coat": "plain", "eyes": "dot", "wear": "none" })
    }

    #[test]
    fn what_each_tells_is_numbers_and_no_more_of_them_than_pets() {
        let one = json!({ "job": "own", "count": 2, "sign": { "about": "own", "count": 1, "is": "bad" } });
        let none = json!({ "job": "none", "count": 0, "sign": null });
        let fine = json!({ "tells": vec![one.clone(); most()] });
        assert_eq!(check(&fine), Ok(()));
        assert_eq!(check(&json!({ "tells": [none] })), Ok(()));
        let mut title = one.clone();
        title["title"] = "Tidy the docs".into();
        for wrong in [
            json!(vec![one.clone(); most() + 1]),
            json!([title]),
            json!([{ "job": "merge", "count": 0, "sign": null }]),
            json!([{ "job": "own", "count": "2", "sign": null }]),
            json!("own"),
        ] {
            assert!(check(&json!({ "tells": wrong })).is_err(), "{wrong}");
        }
    }

    #[test]
    fn only_so_many_go_along_and_only_pets() {
        let drawn = json!({ "id": 9, "name": "Bebek", "kind": "drawn", "cells": ".".repeat(432) });
        let mut styled = cat();
        styled["style"] = "clay".into();
        for fine in [
            json!({}),
            json!({ "others": [styled] }),
            json!({ "others": [] }),
            json!({ "others": [cat(), cat(), drawn] }),
        ] {
            assert_eq!(check(&fine), Ok(()), "{fine}");
        }
        let mut more = cat();
        more["script"] = "alert(1)".into();
        let mut long = cat();
        long["name"] = "k".repeat(LONGEST + 1).into();
        for wrong in [
            json!(vec![cat(); most()]),
            json!([more]),
            json!([long]),
            json!([{ "id": 1, "name": "Kopi" }]),
            json!(["Kopi"]),
            json!([null]),
            json!("Kopi"),
            json!(null),
        ] {
            assert!(check(&json!({ "others": wrong })).is_err(), "{wrong}");
        }
    }
}
