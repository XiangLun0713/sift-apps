//! The pets that go out beside the first one. A pet is data only, and what the windows get is checked here once more.

use serde::Deserialize;
use serde_json::Value;

/// Beside the first one.
const MOST: usize = 3;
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
        cells: String,
    },
}

/// Refuses a pet that brings too many others, or something that is no pet.
pub fn check(pet: &Value) -> Result<(), String> {
    let Some(others) = pet.get("others") else {
        return Ok(());
    };
    let wrong = || "These pets can't go out together".to_string();
    let others = others.as_array().ok_or_else(wrong)?;
    let is_pet = |one: &Value| {
        let short = |v: &Value| v.as_str().is_none_or(|text| text.len() <= LONGEST);
        one.as_object().is_some_and(|o| o.values().all(short)) && Look::deserialize(one).is_ok()
    };
    if others.len() > MOST || !others.iter().all(is_pet) {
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
    fn at_most_three_go_along_and_only_pets() {
        let drawn = json!({ "id": 9, "name": "Bebek", "kind": "drawn", "cells": ".".repeat(432) });
        for fine in [
            json!({}),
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
            json!([cat(), cat(), cat(), cat()]),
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
