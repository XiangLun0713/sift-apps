//! Text that looks like a key or a password, or that says who you are.

/// How keys begin, and how many letters follow at least.
const FORMS: &[(&str, usize)] = &[
    ("ghp_", 20),
    ("gho_", 20),
    ("ghu_", 20),
    ("ghs_", 20),
    ("ghr_", 20),
    ("github_pat_", 20),
    ("glpat-", 16),
    ("xoxa-", 10),
    ("xoxb-", 10),
    ("xoxp-", 10),
    ("xoxr-", 10),
    ("xoxs-", 10),
    ("xapp-", 10),
    ("hooks.slack.com/services/", 10),
    ("sk-", 20),
    ("sk_live_", 10),
    ("rk_live_", 10),
    ("sk_test_", 10),
    ("whsec_", 16),
    ("AKIA", 16),
    ("ASIA", 16),
    ("AIza", 30),
    ("ya29.", 20),
    ("npm_", 30),
    ("pypi-", 20),
    ("hf_", 30),
    ("dop_v1_", 20),
    ("SG.", 20),
    ("eyJ", 30),
];
/// Beside one of these, a long random string is taken for the thing itself.
const BESIDE: &[&str] = &[
    "token",
    "password",
    "passwd",
    "passphrase",
    "pwd",
    "secret",
    "apikey",
    "api_key",
    "api-key",
    "api key",
    "private key",
    "private_key",
    "access key",
    "access_key",
    "credential",
    "bearer",
    "authorization",
];
const LONG: usize = 16;

fn part(c: char) -> bool {
    c.is_ascii_alphanumeric() || "_-+/=.".contains(c)
}

fn is_key(line: &str) -> bool {
    FORMS.iter().any(|(start, more)| {
        line.match_indices(start).any(|(at, _)| {
            let before = line[..at].chars().next_back();
            let after = &line[at + start.len()..];
            !before.is_some_and(|c| c.is_ascii_alphanumeric())
                && after.chars().take_while(|c| part(*c)).count() >= *more
        })
    })
}

/// Letters and digits that take turns, as nobody writes them. A name such as `sha256Checksum` does not.
fn is_random(run: &str) -> bool {
    let kinds: Vec<bool> = (run.chars().filter(char::is_ascii_alphanumeric))
        .map(|c| c.is_ascii_digit())
        .collect();
    let turns = kinds.windows(2).filter(|two| two[0] != two[1]).count();
    kinds.len() >= LONG && turns >= 4
}

fn has_password(line: &str) -> bool {
    line.split("://").skip(1).any(|rest| {
        let host = rest.split(['/', ' ', '"', '\'', '`']).next().unwrap_or("");
        host.split_once('@')
            .is_some_and(|(who, _)| who.contains(':'))
    })
}

fn is_mail(line: &str) -> bool {
    let edge = |c: char| !(c.is_alphanumeric() || "._%+-@".contains(c));
    line.split(edge).any(|w| {
        let w = w.trim_matches('.');
        w.split_once('@').is_some_and(|(who, host)| {
            let end = host.rsplit_once('.').map_or("", |(_, end)| end);
            !who.is_empty() && end.len() > 1 && end.chars().all(char::is_alphabetic)
        })
    })
}

/// The folder of a person, in an address of a file.
fn is_home(line: &str) -> bool {
    ["/Users/", "/home/"].iter().any(|start| {
        line.match_indices(start)
            .any(|(at, _)| line[at + start.len()..].starts_with(char::is_alphanumeric))
    })
}

/// What is in the line `at`, in words that follow “this looks like”. What it found is not repeated, so that no key
/// lands in a log or on a screen that you share.
pub fn found(lines: &[&str], at: usize) -> Vec<&'static str> {
    let line = lines[at];
    let mut all = Vec::new();
    // Up to one line away, as a value stands under its name.
    let near = lines[at.saturating_sub(1)..lines.len().min(at + 2)]
        .join("\n")
        .to_lowercase();
    let beside = BESIDE.iter().any(|w| near.contains(w));
    // The code of a layout or a pet is long and random too, and is read by itself.
    let plain: Vec<&str> = (line.split_whitespace())
        .filter(|w| super::send::inside(w).is_none())
        .collect();
    let plain = plain.join(" ");
    let is_long = beside && plain.split(|c| !part(c)).any(is_random);
    if line.contains("-----BEGIN") && line.contains("PRIVATE KEY") {
        all.push("a private key");
    } else if is_long || is_key(&plain) {
        all.push("a key or a token");
    }
    if has_password(line) {
        all.push("an address with a password");
    } else if is_mail(line) {
        all.push("an e-mail address");
    }
    if is_home(line) {
        all.push("a folder on your Mac");
    }
    all
}

#[cfg(test)]
mod tests {
    use super::found;

    fn one(text: &str) -> Vec<&'static str> {
        let lines: Vec<&str> = text.lines().collect();
        (0..lines.len()).flat_map(|at| found(&lines, at)).collect()
    }

    #[test]
    fn known_forms_are_found_wherever_they_stand() {
        let more = "aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5";
        for start in [
            "ghp_",
            "github_pat_",
            "sk-",
            "sk-ant-",
            "xoxb-",
            "AKIA",
            "AIza",
            "npm_",
            "eyJ",
        ] {
            let text = format!("const a = '{start}{more}';");
            assert_eq!(one(&text), ["a key or a token"], "{start}");
        }
        assert_eq!(
            one(concat!("-----BEGIN ", "OPENSSH PRIVATE KEY-----")),
            ["a private key"]
        );
        assert_eq!(
            one("https://kim:hunter2@example.com/x"),
            ["an address with a password"]
        );
        assert_eq!(one("Ask kim@example.com."), ["an e-mail address"]);
        assert_eq!(
            one(concat!("in /Users", "/kim/code")),
            ["a folder on your Mac"]
        );
    }

    #[test]
    fn a_long_random_string_counts_only_beside_such_a_word() {
        let random = "f3a9c1d47b20e8856a1c";
        assert_eq!(
            one(&format!("const token = '{random}'")),
            ["a key or a token"]
        );
        assert_eq!(
            one(&format!("// the password\n'{random}'")),
            ["a key or a token"]
        );
        assert!(one(&format!("const commit = '{random}'")).is_empty());
        let code = "layout1-eyJuIjoiQnJpZWYgcmlnaHQiLCJsIjoiMSIsInAiOnt9fQ==";
        assert!(one(&format!("a token\n{code}")).is_empty());
    }

    #[test]
    fn plain_code_is_no_finding() {
        for text in [
            "const tokens = pr.files.filter((f) => f.path.includes('token'));",
            "The task-list and sk-1 are fine, and so is eyJ.",
            "password: isPasswordFieldVisible2 || sha256Checksum",
            "<svg xmlns=\"http://www.w3.org/2000/svg\"/> @media robin@ @kim",
            "See https://example.com/@kim:here and /Users/ for more",
        ] {
            assert_eq!(one(text), Vec::<&str>::new(), "{text}");
        }
    }
}
