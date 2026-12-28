//! macOS hands over the link that starts Sift before Sift has its window, its settings and its database. Such links wait.

use std::sync::Mutex;

/// The links that came too early, or nothing once Sift has started.
pub struct Early(Mutex<Option<Vec<String>>>);

impl Default for Early {
    fn default() -> Self {
        Self(Mutex::new(Some(Vec::new())))
    }
}

impl Early {
    /// The links to follow now. Before the start there are none, and these are kept.
    pub fn come(&self, links: Vec<String>) -> Vec<String> {
        match &mut *self.0.lock().unwrap() {
            Some(waiting) => {
                waiting.extend(links);
                Vec::new()
            }
            None => links,
        }
    }

    /// Sift is ready. Gives the links that waited, in the order they came.
    pub fn started(&self) -> Vec<String> {
        self.0.lock().unwrap().take().unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ONE: &str = "sift://pr/acme/web/1";
    const TWO: &str = "sift://pr/globex/app/2";

    fn links(all: &[&str]) -> Vec<String> {
        all.iter().map(ToString::to_string).collect()
    }

    #[test]
    fn a_link_that_starts_sift_waits_until_it_is_ready() {
        let early = Early::default();
        assert!(early.come(links(&[ONE])).is_empty());
        assert_eq!(early.started(), [ONE]);
        assert!(early.started().is_empty());
    }

    #[test]
    fn a_link_for_an_open_sift_is_followed_at_once() {
        let early = Early::default();
        assert!(early.started().is_empty());
        assert_eq!(early.come(links(&[ONE])), [ONE]);
        assert!(early.started().is_empty());
    }

    #[test]
    fn two_links_at_once_keep_their_order() {
        let early = Early::default();
        early.come(links(&[ONE, TWO]));
        early.come(links(&[ONE]));
        assert_eq!(early.started(), [ONE, TWO, ONE]);
        assert_eq!(early.come(links(&[TWO, ONE])), [TWO, ONE]);
    }
}
