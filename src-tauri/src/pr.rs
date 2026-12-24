use serde::{Deserialize, Serialize};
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

impl PrRef {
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
    use super::PrRef;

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
