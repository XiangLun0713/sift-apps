//! What GitHub is asked for news, how often, and what of the answer is about a repository you allow.

use crate::{
    config::Config,
    github::Said,
    poll::limit::header,
    pr::{PrRef, is_name, is_repository},
};
use serde_json::Value;
use std::collections::BTreeMap;

/// GitHub's own minimum. It asks for more when it is busy.
const EVERY: u64 = 60;
/// After a refusal, which only you can mend.
const REFUSED: u64 = 3600;
const NO: &str = "This sign-in may not read your GitHub notifications, so this stays off. Sift still checks GitHub at your sync times.";

#[derive(Debug, PartialEq)]
pub enum About {
    Pr(PrRef),
    /// Checks ran. GitHub names only the branch.
    Branch {
        owner: String,
        repo: String,
        branch: String,
    },
}

#[derive(Debug, PartialEq)]
pub struct News {
    pub reason: String,
    pub about: About,
}

#[derive(Debug, PartialEq)]
pub enum Heard {
    Nothing,
    News(Vec<News>),
    /// This sign-in may not read them.
    Refused,
    /// No answer, or asked too often.
    Failed,
}

/// What was heard so far. Only in memory, so each start begins with a look around that tells nothing.
#[derive(Debug, Default)]
pub struct Listener {
    /// The repositories it was asked for.
    scopes: Vec<String>,
    /// Before this moment GitHub does not want to be asked.
    next: u64,
    /// When GitHub last answered. 0 before the first time.
    answered: u64,
    /// `Last-Modified` of the last answer, sent back so that "nothing new" costs nothing.
    modified: String,
    /// The threads of the last answer, by id, with their time.
    seen: BTreeMap<String, String>,
    /// The newest time among all that was heard.
    newest: String,
    /// The time of what was told last, by kind and PR.
    told: BTreeMap<String, String>,
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn status(head: &str) -> u16 {
    let code = head.split_whitespace().nth(1);
    code.and_then(|c| c.parse().ok()).unwrap_or(0)
}

/// Asked too often is a 403 as well, but passes by itself.
fn refused(said: &Said) -> bool {
    let error = said.error.as_deref().unwrap_or_default().to_lowercase();
    matches!(status(&said.head), 401 | 403 | 404) && !error.contains("rate limit")
}

fn every(head: &str) -> u64 {
    let asked = header(head, "x-poll-interval").and_then(|v| v.parse().ok());
    asked.unwrap_or(EVERY).clamp(EVERY, 86_400)
}

/// The branch in a title such as `CI workflow run failed for feat/pay branch`. It is only compared with your own.
fn branch_in(title: &str) -> Option<&str> {
    let (_, branch) = title.strip_suffix(" branch")?.rsplit_once(" for ")?;
    Some(branch).filter(|b| !b.is_empty())
}

/// Nothing when it is about a repository you did not allow, or not about a PR.
fn about(config: &Config, thread: &Value) -> Option<About> {
    let (owner, repo) = (
        s(&thread["repository"]["owner"]["login"]),
        s(&thread["repository"]["name"]),
    );
    if !is_name(owner) || !is_repository(repo) || !config.has(owner, repo) {
        return None;
    }
    let (owner, repo) = (owner.to_string(), repo.to_string());
    let subject = &thread["subject"];
    match s(&subject["type"]) {
        "PullRequest" => {
            let (_, number) = s(&subject["url"]).rsplit_once("/pulls/")?;
            let number = number.parse().ok().filter(|n| *n > 0)?;
            Some(About::Pr(PrRef {
                owner,
                repo,
                number,
            }))
        }
        "CheckSuite" => Some(About::Branch {
            owner,
            repo,
            branch: branch_in(s(&subject["title"]))?.into(),
        }),
        _ => None,
    }
}

impl Listener {
    /// Forgets all but when it may ask again.
    pub fn forget(&mut self) {
        *self = Self {
            next: self.next,
            ..Self::default()
        };
    }

    /// With another list of repositories it starts over, so that nothing old counts as news.
    pub fn only(&mut self, scopes: Vec<String>) {
        if self.scopes != scopes {
            self.forget();
            self.scopes = scopes;
        }
    }

    /// `hold` is until when GitHub does not want to be asked anything, and `rests` an hour in which Sift asks nothing by
    /// itself. Without a repository there is nothing to hear.
    pub fn is_due(&self, now: u64, hold: u64, rests: bool) -> bool {
        // A clock that was set back must not put this off for long.
        let waits = self.next > now && self.next - now <= 86_400;
        !rests && !waits && hold <= now && !self.scopes.is_empty()
    }

    pub fn answered(&self) -> u64 {
        self.answered
    }

    /// The first page holds the newest 50. Should there ever be more at once, the next check brings the rest.
    pub fn question(&self) -> Vec<String> {
        let mut args = vec!["api".to_string(), "notifications?per_page=50".into()];
        if !self.modified.is_empty() {
            let since = format!("If-Modified-Since: {}", self.modified);
            args.extend(["-H".into(), since]);
        }
        args
    }

    /// Whether this sign-in may be used, as a sentence when not.
    pub fn may_hear(&mut self, said: &Said, now: u64) -> Result<(), String> {
        self.next = now + every(&said.head);
        match &said.error {
            None => Ok(()),
            Some(_) if refused(said) => Err(NO.into()),
            Some(e) => Err(format!("GitHub did not answer, so this stays off. {e}")),
        }
    }

    pub fn take(&mut self, said: &Said, config: &Config, now: u64) -> Heard {
        self.next = now + every(&said.head);
        if status(&said.head) == 304 {
            self.answered = now;
            return Heard::Nothing;
        }
        if said.error.is_some() {
            if refused(said) {
                self.next = now + REFUSED;
                return Heard::Refused;
            }
            return Heard::Failed;
        }
        let Ok(Value::Array(all)) = serde_json::from_str(&said.body) else {
            return Heard::Failed;
        };
        let first = self.answered == 0;
        self.answered = now;
        self.modified = header(&said.head, "last-modified")
            .unwrap_or_default()
            .into();
        let (mut news, mut seen) = (Vec::new(), BTreeMap::new());
        let mut newest = self.newest.clone();
        for thread in &all {
            let Some(about) = about(config, thread) else {
                continue;
            };
            let (id, at) = (s(&thread["id"]), s(&thread["updated_at"]));
            // One that was on a later page before is older than what was heard.
            let new = at >= self.newest.as_str()
                && self.seen.get(id).is_none_or(|was| was.as_str() != at);
            seen.insert(id.to_string(), at.to_string());
            if at > newest.as_str() {
                newest = at.into();
            }
            if new && !first {
                let reason = s(&thread["reason"]).into();
                news.push(News { reason, about });
            }
        }
        (self.seen, self.newest) = (seen, newest);
        if news.is_empty() {
            Heard::Nothing
        } else {
            Heard::News(news)
        }
    }

    /// Whether something with this time was not told yet. From now on it was.
    pub fn first_time(&mut self, what: &str, at: &str) -> bool {
        if self.told.get(what).is_some_and(|was| was.as_str() >= at) {
            return false;
        }
        self.told.insert(what.into(), at.into());
        true
    }
}

#[cfg(test)]
#[path = "ask_tests.rs"]
mod tests;
