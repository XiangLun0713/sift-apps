//! What you chose about updates, and how the last starts went. It has a file of its own beside `config.json`: an older
//! Sift writes that one without the fields it does not know, and going back must not lose these.

use super::rules::Wish;
use semver::Version;
use serde::{Deserialize, Serialize};
use std::{fs, path::Path, sync::Mutex};

/// So many starts in a row may fail before Sift offers the version before.
const FAILED: u32 = 2;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Choices {
    /// Looks and loads without being asked. Off: only when you press the button.
    pub by_itself: bool,
    pub beta: bool,
    /// The version you went back from.
    pub left: Option<Version>,
    /// The version that came up last.
    pub last: Option<Version>,
    /// The version that was started last, and how often in a row it did not come up.
    trying: Option<Version>,
    failed: u32,
}

impl Default for Choices {
    fn default() -> Self {
        Self {
            by_itself: true,
            beta: false,
            left: None,
            last: None,
            trying: None,
            failed: 0,
        }
    }
}

impl Choices {
    pub fn wish(&self, asked: bool) -> Wish {
        Wish {
            beta: self.beta,
            left: self.left.clone(),
            asked,
        }
    }

    /// Counts a start as failed until `came_up`. True when the ones before it failed too often.
    pub fn starts(&mut self, mine: &Version) -> bool {
        if self.trying.as_ref() != Some(mine) {
            (self.trying, self.failed) = (Some(mine.clone()), 0);
        }
        self.failed += 1;
        self.failed > FAILED
    }

    /// The window is there. Gives the version before, when this is the first start of another one.
    pub fn came_up(&mut self, mine: &Version) -> Option<Version> {
        self.failed = 0;
        if self.left.as_ref().is_some_and(|left| mine >= left) {
            self.left = None;
        }
        self.last.replace(mine.clone()).filter(|last| last != mine)
    }
}

/// Two changes at once must not undo each other.
static TURN: Mutex<()> = Mutex::new(());

/// A file that cannot be read never keeps Sift from starting.
pub fn load(file: &Path) -> Choices {
    (fs::read(file).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub fn change<T>(file: &Path, f: impl FnOnce(&mut Choices) -> T) -> Result<T, String> {
    let _turn = TURN.lock().unwrap_or_else(|e| e.into_inner());
    let before = load(file);
    let mut next = before.clone();
    let given = f(&mut next);
    if next != before {
        let text = serde_json::to_string_pretty(&next).map_err(|e| e.to_string())?;
        // A crash halfway must not leave half a file.
        let half = file.with_extension("json.next");
        fs::write(&half, text).map_err(|e| e.to_string())?;
        fs::rename(&half, file).map_err(|e| e.to_string())?;
    }
    Ok(given)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(text: &str) -> Version {
        Version::parse(text).unwrap()
    }

    #[test]
    fn the_third_start_after_two_that_failed_offers_the_way_back() {
        let mut c = Choices::default();
        assert!(!c.starts(&v("1.3.0")) && !c.starts(&v("1.3.0")));
        assert!(c.starts(&v("1.3.0")) && c.starts(&v("1.3.0")));
        // Another version starts with a clean sheet, and so does one that came up.
        assert!(!c.starts(&v("1.2.0")) && !c.starts(&v("1.2.0")));
        c.came_up(&v("1.2.0"));
        assert!(!c.starts(&v("1.2.0")));
    }

    #[test]
    fn a_new_version_is_named_once() {
        let mut c = Choices::default();
        assert_eq!(c.came_up(&v("1.2.0")), None, "nobody updated to the first");
        assert_eq!(c.came_up(&v("1.2.0")), None);
        assert_eq!(c.came_up(&v("1.3.0")), Some(v("1.2.0")));
        assert_eq!(c.came_up(&v("1.3.0")), None);
    }

    #[test]
    fn the_version_you_left_is_forgotten_once_you_are_past_it() {
        let mut c = Choices {
            left: Some(v("1.3.0")),
            ..Choices::default()
        };
        c.came_up(&v("1.2.0"));
        assert_eq!(c.wish(false).left, Some(v("1.3.0")));
        c.came_up(&v("1.3.1"));
        assert_eq!(c.left, None);
    }

    #[test]
    fn choices_come_back_and_a_broken_file_costs_nothing_else() {
        let file = std::env::temp_dir().join(format!("sift-updates-{}.json", std::process::id()));
        let _ = fs::remove_file(&file);
        assert!(load(&file).by_itself && !load(&file).beta);
        change(&file, |c| c.by_itself = false).unwrap();
        assert!(!load(&file).by_itself);
        fs::write(&file, "{").unwrap();
        assert_eq!(load(&file), Choices::default());
        change(&file, |c| c.beta = true).unwrap();
        assert!(load(&file).beta);
        fs::remove_file(&file).unwrap();
    }
}
