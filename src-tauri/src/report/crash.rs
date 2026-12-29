//! What Sift keeps of a crash: where in its own code it was, and nothing that was said. The text of a panic can hold a
//! path or a repository, so it is never looked at. The newest five, in one small file.

use serde::{Deserialize, Serialize};
use std::{
    fs,
    panic::Location,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
};

const MOST: usize = 5;

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
pub struct Crash {
    /// The version of Sift that crashed. It can be older than the one that tells you.
    version: String,
    /// The screen that was open, by its name in the code.
    place: String,
    /// In Sift's own code. Empty when it was in the code of somebody else.
    file: String,
    line: u32,
    column: u32,
    /// Whether Sift ended, or the window went empty. Otherwise it went on.
    stopped: bool,
    /// Whether you were told about it.
    told: bool,
}

/// Only letters, digits and these, so that no path of yours and no `owner/repo#1` fits.
fn plain(text: &str, more: &str) -> bool {
    text.len() <= 60
        && text
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || more.contains(c))
}

/// A file of Sift's own Rust code, or of its built interface. Anything else is left out.
fn own(file: &str) -> &str {
    let rust = file.starts_with("src/") && file.ends_with(".rs") && plain(file, "/_.");
    let page = file.ends_with(".js") && plain(file, "-.");
    if rust || page { file } else { "" }
}

pub struct Kept {
    file: PathBuf,
    version: String,
    place: Mutex<String>,
    writing: Mutex<()>,
}

/// Empty while reports are off, and then nothing here does anything.
static KEPT: OnceLock<Kept> = OnceLock::new();
pub fn kept() -> Option<&'static Kept> {
    KEPT.get()
}

/// From now on, what goes wrong in Sift is kept. What was printed about it before still is.
pub fn watch(dir: &Path, version: String) {
    if KEPT.set(Kept::new(dir, version)).is_err() {
        return;
    }
    let before = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        if let (Some(kept), Some(at)) = (kept(), info.location()) {
            // macOS runs the window on the main thread. Without it, there is no Sift.
            kept.panicked(at, std::thread::current().name() == Some("main"));
        }
        before(info);
    }));
}

impl Kept {
    fn new(dir: &Path, version: String) -> Self {
        Self {
            file: dir.join("crashes.json"),
            version,
            place: Mutex::default(),
            writing: Mutex::default(),
        }
    }

    /// The newest first. A file that cannot be read holds nothing.
    pub fn all(&self) -> Vec<Crash> {
        (fs::read(&self.file).ok())
            .and_then(|text| serde_json::from_slice(&text).ok())
            .unwrap_or_default()
    }

    fn write(&self, all: &[Crash]) -> Result<(), String> {
        let text = serde_json::to_vec(all).map_err(|e| e.to_string())?;
        // Put in place whole, because Sift can end in the middle of this.
        let next = self.file.with_extension("next");
        fs::write(&next, text)
            .and_then(|()| fs::rename(&next, &self.file))
            .map_err(|e| e.to_string())
    }

    /// Which screen is open now.
    pub fn stands_at(&self, place: &str) {
        if plain(place, "-/")
            && let Ok(mut at) = self.place.lock()
        {
            *at = place.into();
        }
    }

    fn panicked(&self, at: &Location, stopped: bool) {
        self.add(at.file(), at.line(), at.column(), stopped);
    }

    /// Runs inside a panic, so it never waits and never panics itself.
    pub fn add(&self, file: &str, line: u32, column: u32, stopped: bool) {
        let Ok(_writing) = self.writing.try_lock() else {
            return;
        };
        let file = own(file);
        let crash = Crash {
            version: self.version.clone(),
            place: self.place.try_lock().map_or(String::new(), |p| p.clone()),
            line: if file.is_empty() { 0 } else { line },
            column: if file.is_empty() { 0 } else { column },
            file: file.into(),
            stopped,
            told: false,
        };
        let mut all = self.all();
        // What goes wrong again and again is written once.
        if all.first() == Some(&crash) {
            return;
        }
        all.retain(|c| {
            *c != Crash {
                told: c.told,
                ..crash.clone()
            }
        });
        all.insert(0, crash);
        all.truncate(MOST);
        let _ = self.write(&all);
    }

    /// You were told, so the next start says nothing about these.
    pub fn told(&self) -> Result<(), String> {
        let _writing = self.writing.lock().map_err(|e| e.to_string())?;
        let mut all = self.all();
        for crash in &mut all {
            crash.told = true;
        }
        self.write(&all)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fresh(name: &str) -> Kept {
        let dir = std::env::temp_dir().join(format!("sift-crash-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Kept::new(&dir, "1.2.0".into())
    }

    #[test]
    fn a_crash_keeps_where_it_was_and_not_what_it_said() {
        let kept = std::sync::Arc::new(fresh("panic"));
        kept.stands_at("settings/risk");
        let (inside, me) = (kept.clone(), std::thread::current().id());
        let before = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            if std::thread::current().id() == me {
                inside.panicked(info.location().unwrap(), true);
            }
        }));
        let line = line!() + 2;
        let done = std::panic::catch_unwind(|| {
            panic!("could not read ~/code/acme/web/secret.ts of acme/web#12");
        });
        std::panic::set_hook(before);
        assert!(done.is_err());
        let all = kept.all();
        assert_eq!(all.len(), 1);
        assert_eq!(
            (&*all[0].file, all[0].line, &*all[0].place, all[0].stopped),
            ("src/report/crash.rs", line, "settings/risk", true)
        );
        let text = fs::read_to_string(&kept.file).unwrap();
        for word in ["acme", "web", "secret", "code/", "could not", "#12"] {
            assert!(!text.contains(word), "{word} is in {text}");
        }
    }

    #[test]
    fn only_files_of_sift_are_named() {
        assert_eq!(own("src/poll/limit.rs"), "src/poll/limit.rs");
        assert_eq!(own("chunk-egyggxy9.js"), "chunk-egyggxy9.js");
        for other in [
            "/home/robin/.cargo/registry/src/serde/lib.rs",
            "~/code/acme/web/src/a.rs",
            "../acme/a.js",
            "acme/web.js",
            "src/acme/Web.rs",
            "src/a b.rs",
            "https://example.com/a.js",
        ] {
            assert_eq!(own(other), "", "{other}");
        }
    }

    #[test]
    fn a_place_that_is_no_name_of_a_screen_is_not_kept() {
        let kept = fresh("place");
        kept.stands_at("pet/pet");
        kept.stands_at("acme/web#12");
        kept.stands_at("My PR");
        kept.add("src/a.rs", 1, 1, false);
        assert_eq!(kept.all()[0].place, "pet/pet");
    }

    #[test]
    fn keeps_the_newest_five_and_each_once() {
        let kept = fresh("five");
        for line in [1, 2, 3, 4, 5, 6, 6, 3] {
            kept.add("src/a.rs", line, 1, false);
        }
        let lines: Vec<u32> = kept.all().iter().map(|c| c.line).collect();
        assert_eq!(lines, [3, 6, 5, 4, 2]);
    }

    #[test]
    fn one_you_were_told_about_is_told_again_only_when_it_comes_back() {
        let kept = fresh("told");
        kept.add("src/a.rs", 1, 1, true);
        kept.told().unwrap();
        assert!(kept.all()[0].told);
        kept.add("src/a.rs", 1, 1, true);
        assert_eq!(kept.all().len(), 1);
        assert!(!kept.all()[0].told);
    }

    #[test]
    fn a_broken_file_is_no_crash_of_its_own() {
        let kept = fresh("broken");
        fs::write(&kept.file, "{").unwrap();
        assert_eq!(kept.all(), []);
        kept.add("src/a.rs", 1, 1, true);
        assert_eq!(kept.all().len(), 1);
    }

    /// The tests above make their own. Sift itself has none, so nothing is kept or written.
    #[test]
    fn off_keeps_nothing() {
        assert!(kept().is_none());
    }
}
