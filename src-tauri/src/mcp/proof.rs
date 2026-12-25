//! No proof, no comment: the code an AI quotes must stand in the diff. A finding that was made up is refused here, before
//! you see it.

/// The new side of a patch: its line numbers and their text.
fn new_side(patch: &str) -> Vec<(u32, &str)> {
    let (mut out, mut next) = (Vec::new(), 0);
    for l in patch.lines() {
        if let Some(rest) = l.strip_prefix("@@ ") {
            let start = rest.split('+').nth(1).unwrap_or_default();
            let digits: String = start.chars().take_while(char::is_ascii_digit).collect();
            next = digits.parse().unwrap_or(0);
        } else if !l.starts_with(['-', '\\']) {
            out.push((next, l.get(1..).unwrap_or_default()));
            next += 1;
        }
    }
    out
}

/// Spaces do not count, because an AI often loses the indent.
fn squeezed(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The line that a comment on this quote belongs to, which is the last one quoted. `line` only chooses when the same code
/// stands in several places.
pub fn place(patch: &str, quote: &str, line: Option<u32>) -> Result<u32, String> {
    let wanted: Vec<String> = (quote.lines().map(squeezed))
        .filter(|l| !l.is_empty())
        .collect();
    if wanted
        .concat()
        .chars()
        .filter(|c| !c.is_whitespace())
        .count()
        < 4
    {
        return Err("the quote is too short to say which code it is about".into());
    }
    let side: Vec<(u32, String)> = (new_side(patch).into_iter())
        .map(|(n, l)| (n, squeezed(l)))
        .filter(|(_, l)| !l.is_empty())
        .collect();
    let found: Vec<(u32, u32)> = side
        .windows(wanted.len())
        .filter(|w| w.iter().zip(&wanted).all(|((_, l), q)| l.contains(q)))
        .map(|w| (w[0].0, w[w.len() - 1].0))
        .collect();
    match (&found[..], line) {
        ([], _) => Err("that quote is not in the new code of this file".into()),
        ([one], _) => Ok(one.1),
        (_, Some(n)) if found.iter().any(|(from, to)| (*from..=*to).contains(&n)) => Ok(found
            .iter()
            .find(|(from, to)| (*from..=*to).contains(&n))
            .map_or(n, |f| f.1)),
        _ => {
            let at: Vec<String> = found.iter().map(|f| f.1.to_string()).collect();
            Err(format!(
                "that quote is on lines {}. Say which one with \"line\"",
                at.join(", ")
            ))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::place;

    const PATCH: &str = "@@ -1,3 +1,4 @@ start\n const a = 1;\n-  retry(1);\n+  retry(Infinity);\n+  log(a);\n }\n@@ -40,2 +41,3 @@\n const b = 2;\n+  log(a);\n+\n+  done(b);\n\\ No newline at end of file";

    #[test]
    fn a_quote_gives_the_line_it_is_on() {
        assert_eq!(place(PATCH, "retry(Infinity)", None), Ok(2));
        // A wrong line number does not matter when the quote is clear.
        assert_eq!(place(PATCH, "retry(Infinity);", Some(88)), Ok(2));
        assert_eq!(place(PATCH, "const  b = 2", None), Ok(41));
        assert_eq!(place(PATCH, "log(a);\n\ndone(b);", None), Ok(44));
    }

    #[test]
    fn a_made_up_or_removed_line_is_refused() {
        for quote in [
            "timeout = 0",
            "retry(1)",
            "}",
            "",
            "retry(Infinity);\ndone(b);",
        ] {
            assert!(place(PATCH, quote, Some(2)).is_err(), "{quote}");
        }
        assert!(place("", "retry(Infinity)", None).is_err());
    }

    #[test]
    fn the_same_code_twice_needs_a_line() {
        let which = place(PATCH, "log(a);", None).unwrap_err();
        assert!(which.contains("3, 42"));
        assert!(place(PATCH, "log(a);", Some(7)).is_err());
        assert_eq!(place(PATCH, "log(a);", Some(42)), Ok(42));
    }
}
