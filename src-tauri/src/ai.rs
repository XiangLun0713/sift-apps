//! The one door to an AI service. A caller says what kind of work it has, never which model does it. Claude is the only
//! service so far, and all that is its own is in `claude.rs`.

use crate::config::{Config, Reading, voiced};
use serde::Serialize;
use serde_json::Value;
use std::{
    path::{Path, PathBuf},
    sync::OnceLock,
};

pub mod claude;
#[cfg(test)]
mod locks;
#[cfg(test)]
pub mod testing;

/// What kind of work a question is. The service picks its model and effort from this.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub enum Work {
    /// Say what a change is, and what is left to do on it.
    Read,
    /// Turn a question in plain words into filters.
    Find,
    /// Write the words of a new PR.
    Describe,
    /// Look for bugs in the diff alone.
    Check,
    /// Write the questions a reviewer has to answer.
    Question,
    /// Look for problems with the whole code at hand.
    Draft,
    /// Hold what was said against the code.
    Verify,
    /// Put findings in your words.
    Word,
    /// Learn from what you decided.
    Learn,
    /// Answer plain questions about a change, for the fixed rules that judge its risk.
    Weigh,
}

/// Every kind, for the page that says what is asked.
const ALL: [Work; 10] = [
    Work::Read,
    Work::Find,
    Work::Describe,
    Work::Check,
    Work::Question,
    Work::Draft,
    Work::Verify,
    Work::Word,
    Work::Learn,
    Work::Weigh,
];

/// What a service can see besides the question.
#[derive(Clone, Copy)]
pub enum Place<'a> {
    Nowhere,
    /// A folder of code it may read and search, and nothing outside it.
    Code(&'a Path),
}

struct Question<'a> {
    work: Work,
    place: Place<'a>,
    text: &'a str,
    system: &'a str,
    /// The JSON schema of the answer.
    form: &'a str,
}

/// What a service can do. A question that needs more is never sent.
struct Can {
    /// Answers in the form of a JSON schema.
    form: bool,
    /// Reads a folder, and cannot write in it.
    folder: bool,
    /// Works without commands, network, other servers, and settings from the code.
    locked: bool,
}

/// Private, so nothing outside this folder can go around the door. A new service must pass `locks::hold`.
trait Service {
    fn name(&self) -> &'static str;
    fn can(&self) -> Can;
    /// What it calls the model that does this.
    fn model(&self, work: Work) -> &'static str;
    /// Gives `{ said, usd }`: the answer in its form, and the cost where it is known.
    fn answer(&self, question: &Question) -> Result<Value, String>;
    /// What its stored answers start with, so that no service is taken for another.
    fn shelf(&self) -> String {
        format!("{}:", self.name().to_lowercase())
    }
}

fn service() -> impl Service {
    claude::Claude::default()
}

/// The key under which an answer of the service in use is stored.
pub fn shelf(key: String) -> String {
    format!("{}{key}", service().shelf())
}

#[derive(Serialize)]
pub struct Does {
    work: Work,
    model: &'static str,
}
/// Which model of the service in use does what. Nothing is asked for this.
pub fn who_does_what() -> Vec<Does> {
    let service = service();
    ALL.map(|work| Does {
        work,
        model: service.model(work),
    })
    .into()
}

static SETTINGS: OnceLock<PathBuf> = OnceLock::new();

/// Says where your settings are. Until then the door stays shut.
pub fn settings_in(file: PathBuf) {
    let _ = SETTINGS.set(file);
}

/// Read again for each question, because a draft takes minutes and you can turn Claude off meanwhile.
fn reading(file: Option<&PathBuf>) -> Result<Reading, String> {
    let file = file.ok_or("Sift has not found its settings yet")?;
    Config::load(file).map(|c| c.reading)
}

pub fn ask(
    work: Work,
    place: Place,
    text: &str,
    system: &str,
    form: &str,
) -> Result<Value, String> {
    let question = Question {
        work,
        place,
        text,
        system: &voiced(system),
        form,
    };
    #[cfg(test)]
    if let Some(stand_in) = testing::here() {
        return through(&stand_in, Reading::Opened, &question);
    }
    through(&service(), reading(SETTINGS.get())?, &question)
}

/// Callers look at your settings too, before they get anything ready. This is the second lock.
fn through(service: &impl Service, reading: Reading, question: &Question) -> Result<Value, String> {
    let name = service.name();
    if reading == Reading::Off {
        return Err(format!("{name} is off in Settings"));
    }
    let can = service.can();
    let lacks = [
        (can.locked, "work without commands and network"),
        (can.form, "answer in a fixed form"),
        (
            can.folder || matches!(question.place, Place::Nowhere),
            "read code without changing it",
        ),
    ];
    if let Some((_, what)) = lacks.iter().find(|(can, _)| !can) {
        return Err(format!("{name} cannot {what}, so it was not asked"));
    }
    service.answer(question)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::cell::Cell;

    /// Counts how often it is really asked.
    struct Other(Can, Cell<u32>);

    impl Service for Other {
        fn name(&self) -> &'static str {
            "Other"
        }
        fn can(&self) -> Can {
            Can { ..self.0 }
        }
        fn model(&self, _: Work) -> &'static str {
            "Another"
        }
        fn answer(&self, _: &Question) -> Result<Value, String> {
            self.1.set(self.1.get() + 1);
            Ok(json!({ "said": {}, "usd": null }))
        }
    }

    #[test]
    fn the_settings_name_a_model_for_every_kind() {
        let all = json!(who_does_what());
        assert_eq!(all.as_array().unwrap().len(), ALL.len());
        assert_eq!(all[0]["work"], "Read");
        for does in all.as_array().unwrap() {
            assert_ne!(does["model"], "", "{does}");
        }
    }

    fn other(form: bool, folder: bool, locked: bool) -> Other {
        let can = Can {
            form,
            folder,
            locked,
        };
        Other(can, Cell::new(0))
    }

    fn at(place: Place) -> Question {
        Question {
            work: Work::Read,
            place,
            text: "Is it right?",
            system: "Judge.",
            form: "{}",
        }
    }

    #[test]
    fn nothing_is_asked_while_it_is_off() {
        let all = other(true, true, true);
        let question = at(Place::Nowhere);
        assert_eq!(
            through(&all, Reading::Off, &question),
            Err("Other is off in Settings".into())
        );
        assert_eq!(all.1.get(), 0);
        for on in [Reading::All, Reading::Opened] {
            assert!(through(&all, on, &question).is_ok());
        }
        assert_eq!(all.1.get(), 2);
    }

    #[test]
    fn the_door_is_shut_until_it_knows_your_settings() {
        let asked = ask(Work::Read, Place::Nowhere, "q", "s", "{}");
        assert_eq!(asked, Err("Sift has not found its settings yet".into()));
    }

    #[test]
    fn turning_it_off_counts_from_the_next_question() {
        let name = format!("sift-door-{}.json", std::process::id());
        let file = std::env::temp_dir().join(name);
        let says = |text: &str| {
            std::fs::write(&file, text).unwrap();
            reading(Some(&file))
        };
        assert_eq!(says(r#"{"reading":"all"}"#), Ok(Reading::All));
        assert_eq!(says(r#"{"reading":"off"}"#), Ok(Reading::Off));
        // What cannot be read is not a yes.
        assert!(says("{ broken").is_err());
        std::fs::remove_file(&file).unwrap();
    }

    #[test]
    fn a_question_that_needs_more_than_a_service_can_do_is_never_sent() {
        let code = Place::Code(Path::new("/code"));
        for (service, place, missing) in [
            (other(false, true, true), Place::Nowhere, "fixed form"),
            (other(true, true, false), Place::Nowhere, "commands"),
            (other(true, false, true), code, "read code"),
        ] {
            let done = through(&service, Reading::All, &at(place)).unwrap_err();
            assert!(done.contains(missing), "{done}");
            assert_eq!(service.1.get(), 0);
        }
        // It does not have to read a folder when there is none.
        assert!(through(&other(true, false, true), Reading::All, &at(Place::Nowhere)).is_ok());
    }

    #[test]
    fn another_service_never_gets_claudes_answers() {
        assert_eq!(shelf("brief:1:#7:abc".into()), "brief:1:#7:abc");
        assert_eq!(other(true, true, true).shelf(), "other:");
    }
}
