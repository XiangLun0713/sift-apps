//! Whether an answer has the form that was asked for. Not every service promises that, so Sift looks itself.

use serde_json::Value;

/// Knows the words that the forms in `prompts/` use. A test fails when one of them uses another.
pub fn fits(form: &Value, v: &Value) -> bool {
    let kind = match form["type"].as_str() {
        None => true,
        Some("object") => v.is_object(),
        Some("array") => v.is_array(),
        Some("string") => v.is_string(),
        Some("integer") => v.is_i64() || v.is_u64(),
        Some("number") => v.is_number(),
        Some("boolean") => v.is_boolean(),
        Some(_) => false,
    };
    let one_of = form["enum"].as_array().is_none_or(|all| all.contains(v));
    kind && one_of && fields(form, v) && items(form, v) && length(form, v)
}

fn fields(form: &Value, v: &Value) -> bool {
    let Some(has) = v.as_object() else {
        return true;
    };
    let mut wanted = form["required"].as_array().into_iter().flatten();
    wanted.all(|k| k.as_str().is_some_and(|k| has.contains_key(k)))
        && has.iter().all(|(k, v)| match form["properties"].get(k) {
            Some(form) => fits(form, v),
            None => form["additionalProperties"] != false,
        })
}

fn items(form: &Value, v: &Value) -> bool {
    let Some(all) = v.as_array() else {
        return true;
    };
    let within = |most: &str, fine: fn(usize, usize) -> bool| {
        form[most]
            .as_u64()
            .is_none_or(|n| fine(all.len(), n as usize))
    };
    within("maxItems", |has, n| has <= n)
        && within("minItems", |has, n| has >= n)
        && form
            .get("items")
            .is_none_or(|form| all.iter().all(|v| fits(form, v)))
}

fn length(form: &Value, v: &Value) -> bool {
    match (form["maxLength"].as_u64(), v.as_str()) {
        (Some(most), Some(text)) => text.chars().count() as u64 <= most,
        _ => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_answer_in_another_form_is_seen() {
        let form = json!({
            "type": "object", "additionalProperties": false, "required": ["lines"],
            "properties": {
                "lines": { "type": "array", "minItems": 1, "maxItems": 2, "items": {
                    "type": "object", "additionalProperties": false, "required": ["n", "word"],
                    "properties": { "n": { "type": "integer" }, "word": { "enum": ["yes", "no"] } },
                } },
                "say": { "type": "string", "maxLength": 3 },
            },
        });
        let line = json!({ "n": 1, "word": "yes" });
        assert!(fits(&form, &json!({ "lines": [line], "say": "é é" })));
        for bad in [
            json!([]),
            json!({}),
            json!({ "lines": [] }),
            json!({ "lines": [line, line, line] }),
            json!({ "lines": [{ "n": 1.5, "word": "yes" }] }),
            json!({ "lines": [{ "n": 1, "word": "maybe" }] }),
            json!({ "lines": [{ "n": 1 }] }),
            json!({ "lines": [line], "more": 1 }),
            json!({ "lines": [line], "say": "long" }),
        ] {
            assert!(!fits(&form, &bad), "{bad}");
        }
    }

    #[test]
    fn it_knows_every_word_of_our_forms() {
        const KNOWN: [&str; 9] = [
            "type",
            "additionalProperties",
            "required",
            "properties",
            "items",
            "enum",
            "maxItems",
            "minItems",
            "maxLength",
        ];
        fn look(form: &Value, file: &str) {
            for (word, v) in form.as_object().unwrap() {
                assert!(KNOWN.contains(&word.as_str()), "{file} uses {word}");
                match word.as_str() {
                    "properties" => v.as_object().unwrap().values().for_each(|f| look(f, file)),
                    "items" => look(v, file),
                    _ => {}
                }
            }
        }
        let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("prompts");
        let mut seen = 0;
        for file in std::fs::read_dir(folder)
            .unwrap()
            .flatten()
            .map(|f| f.path())
        {
            if file.extension().is_some_and(|e| e == "json") {
                let text = std::fs::read_to_string(&file).unwrap();
                look(
                    &serde_json::from_str(&text).unwrap(),
                    &file.to_string_lossy(),
                );
                seen += 1;
            }
        }
        assert!(seen > 9);
    }
}
