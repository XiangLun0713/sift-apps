use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fmt;

/// A pull request, written as `sift://pr/<owner>/<repo>/<number>` in links and alerts.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrRef {
    pub owner: String,
    pub repo: String,
    pub number: u64,
}

pub fn is_name(s: &str) -> bool {
    !s.is_empty()
        && !s.starts_with('.')
        && s.len() <= 100
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
}

/// GitHub also allows names such as `.github` for a repository.
pub fn is_repository(name: &str) -> bool {
    is_name(name.strip_prefix('.').unwrap_or(name))
}

/// The owner and the repository in a name that `keyOf` gives, such as `acme/web#12`.
pub fn repository_in(key: &str) -> Option<(&str, &str)> {
    key.split_once('#')?.0.split_once('/')
}

impl PrRef {
    /// The PR that GitHub's answer is about. Without a name it is nobody's, and nothing opens it.
    pub fn of(raw: &Value) -> Self {
        let part = |v: &Value| v.as_str().unwrap_or_default().to_string();
        Self {
            owner: part(&raw["repository"]["owner"]["login"]),
            repo: part(&raw["repository"]["name"]),
            number: raw["number"].as_u64().unwrap_or_default(),
        }
    }

    /// Any page can open a `sift://` link, so everything but the exact shape is refused.
    pub fn parse(link: &str) -> Option<Self> {
        let mut parts = link.strip_prefix("sift://pr/")?.split('/');
        let (owner, repo, number) = (parts.next()?, parts.next()?, parts.next()?);
        if parts.next().is_some() || !is_name(owner) || !is_name(repo) {
            return None;
        }
        if !number.chars().all(|c| c.is_ascii_digit()) {
            return None;
        }
        let number = number.parse().ok().filter(|n| *n > 0)?;
        Some(Self {
            owner: owner.into(),
            repo: repo.into(),
            number,
        })
    }
}

impl fmt::Display for PrRef {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "sift://pr/{}/{}/{}", self.owner, self.repo, self.number)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_it_writes() {
        let pr = PrRef {
            owner: "acme".into(),
            repo: "web.app".into(),
            number: 42,
        };
        assert_eq!(PrRef::parse(&pr.to_string()), Some(pr));
    }

    #[test]
    fn a_repository_is_a_plain_name_that_may_start_with_a_dot() {
        for good in ["web", ".github", "web.app", "a_b-c"] {
            assert!(is_repository(good), "{good}");
        }
        for bad in ["", ".", "..", "a/b", "a b", "a:b", "web is:open"] {
            assert!(!is_repository(bad), "{bad}");
        }
        assert_eq!(repository_in("acme/.github#1"), Some(("acme", ".github")));
        assert_eq!(repository_in("acme#1"), None);
    }

    #[test]
    fn refuses_other_shapes() {
        for link in [
            "https://github.com/acme/web/pull/1",
            "sift://pr/acme/web",
            "sift://pr/acme/web/0",
            "sift://pr/acme/web/+1",
            "sift://pr/acme/web/1/files",
            "sift://pr/acme/web/1?x=1",
            "sift://pr/acme/../1",
            "sift://pr/acme/$(id)/1",
            "sift://pr//web/1",
        ] {
            assert_eq!(PrRef::parse(link), None, "{link}");
        }
    }
}
