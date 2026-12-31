//! The one door to an AI service. A caller says what kind of work it has, never who does it or with which model. You
//! choose that in Settings, and all that is a service's own is in its file.

use crate::{
    config::{Config, Reading, voiced},
    workers::{Room, Seat},
};
pub use chosen::{Chosen, Id, Job, choose, listed, reader, shelf};
pub use run::tidy;
use serde::Serialize;
use serde_json::Value;
use std::{
    path::{Path, PathBuf},
    sync::OnceLock,
};

mod chosen;
mod claude;
mod codex;
mod form;
mod gemini;
mod grok;
pub mod halt;
#[cfg(test)]
mod locks;
mod run;
pub mod services;
pub mod state;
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
    /// What it calls the model that does this. Empty when it picks one itself.
    fn model(&self, work: Work) -> String;
    /// Gives `{ said, usd }`: the answer in its form, and the cost where it is known.
    fn answer(&self, question: &Question) -> Result<Value, String>;
}

#[derive(Serialize)]
pub struct Does {
    work: Work,
    by: Option<Id>,
    model: String,
}
/// Which service does what, and with which model. Nothing is asked for this.
pub fn who_does_what(chosen: Option<&Chosen>) -> Vec<Does> {
    ALL.map(|work| {
        let by = chosen::who(chosen, work.job());
        let model = |id| services::of(id, chosen::model(chosen, id)).model(work);
        Does {
            work,
            by,
            model: by.map(model).unwrap_or_default(),
        }
    })
    .into()
}

static SETTINGS: OnceLock<PathBuf> = OnceLock::new();

/// Says where your settings are. Until then the door stays shut.
pub fn settings_in(file: PathBuf) {
    let _ = SETTINGS.set(file);
}

/// Read again for each question, because a draft takes minutes and you can turn a service off meanwhile.
fn settings(file: Option<&PathBuf>) -> Result<Config, String> {
    Config::load(file.ok_or("Sift has not found its settings yet")?)
}

/// Whether this may be asked at all. Callers look before they get anything ready, and the door looks again.
pub fn may(config: &Config, job: Job) -> Result<Id, String> {
    let who = chosen::who(config.ai.as_ref(), job);
    if config.reading == Reading::Off {
        return Err(off(who));
    }
    who.ok_or_else(|| NOBODY.into())
}

/// Which one opens in your own checkout. You start that yourself and talk to it there, so it also works while nothing is
/// read by itself.
pub fn fixer(config: &Config) -> Result<Id, String> {
    chosen::who(config.ai.as_ref(), Job::Fix).ok_or_else(|| NOBODY.into())
}

/// The services you connected.
pub fn connected(config: &Config) -> Vec<Id> {
    let all = chosen::EVERY.into_iter();
    all.filter(|id| chosen::is_connected(config.ai.as_ref(), *id))
        .collect()
}

const NOBODY: &str = "No AI service does this yet. Choose one in Settings";

fn off(who: Option<Id>) -> String {
    format!("{} is off in Settings", who.map_or("AI", services::name))
}

/// `key` is where the answer is stored, made with `shelf`. It says who is asked, so that an answer always lies with the
/// one who gave it, whatever you choose meanwhile.
pub fn ask(
    work: Work,
    place: Place,
    key: &str,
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
        return through(&stand_in, &question);
    }
    let id = chosen::whose(key).ok_or(NOBODY)?;
    let (_seat, config) = turn(&ROOM, SETTINGS.get(), id)?;
    let model = chosen::model(config.ai.as_ref(), id);
    through(&*services::of(id, model), &question)
}

/// Each is a program of its own, so only so many run at once. Four of them can be the round in the background.
static ROOM: Room = Room::of(8);

/// Waits for a place and only then looks at your settings, so what you turned off meanwhile does not start after all.
fn turn<'a>(room: &'a Room, file: Option<&PathBuf>, id: Id) -> Result<(Seat<'a>, Config), String> {
    let seat = room.enter();
    let config = settings(file)?;
    let_in(&config, id)?;
    Ok((seat, config))
}

fn let_in(config: &Config, id: Id) -> Result<(), String> {
    if config.reading == Reading::Off {
        return Err(off(Some(id)));
    }
    if !chosen::is_connected(config.ai.as_ref(), id) {
        return Err(format!("{} is not connected", services::name(id)));
    }
    Ok(())
}

fn through(service: &dyn Service, question: &Question) -> Result<Value, String> {
    let name = service.name();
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
        fn model(&self, _: Work) -> String {
            "Another".into()
        }
        fn answer(&self, _: &Question) -> Result<Value, String> {
            self.1.set(self.1.get() + 1);
            Ok(json!({ "said": {}, "usd": null }))
        }
    }

    #[test]
    fn what_waited_does_not_start_once_you_turned_it_off() {
        let file = std::env::temp_dir().join(format!("sift-turn-{}.json", std::process::id()));
        let on = |ids: &str| {
            let ai = format!(r#"{{"ai":{{"connected":[{ids}],"by":{{}},"models":{{}}}}}}"#);
            std::fs::write(&file, ai).unwrap();
        };
        on(r#""codex""#);
        let room = Room::of(1);
        let seat = turn(&room, Some(&file), Id::Codex).unwrap();
        std::thread::scope(|t| {
            let waits = t.spawn(|| turn(&room, Some(&file), Id::Codex).map(|_| ()));
            std::thread::sleep(std::time::Duration::from_millis(50));
            on("");
            drop(seat);
            assert_eq!(waits.join().unwrap(), Err("Codex is not connected".into()));
        });
        std::fs::remove_file(file).unwrap();
    }

    #[test]
    fn the_settings_name_a_model_for_every_kind() {
        let all = json!(who_does_what(None));
        assert_eq!(all.as_array().unwrap().len(), ALL.len());
        assert_eq!(all[0]["work"], "Read");
        for does in all.as_array().unwrap() {
            assert_ne!(does["model"], "", "{does}");
            assert_eq!(does["by"], "claude", "{does}");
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

    fn read(text: &str) -> Config {
        serde_json::from_str(text).unwrap()
    }

    #[test]
    fn only_a_connected_service_is_let_in_and_none_while_it_is_off() {
        let off = read(r#"{"reading":"off"}"#);
        assert_eq!(
            let_in(&off, Id::Claude),
            Err("Claude is off in Settings".into())
        );
        assert!(may(&off, Job::Read).is_err());
        let old = read(r#"{"reading":"all"}"#);
        assert!(let_in(&old, Id::Claude).is_ok());
        assert_eq!(
            let_in(&old, Id::Codex),
            Err("Codex is not connected".into())
        );
        let new = read(r#"{"ai":{"connected":["codex"],"by":{"read":"codex"}}}"#);
        assert!(let_in(&new, Id::Codex).is_ok());
        assert!(let_in(&new, Id::Claude).is_err());
        assert_eq!(may(&new, Job::Read), Ok(Id::Codex));
        assert_eq!(may(&new, Job::Review), Err(NOBODY.into()));
        // Unreadable is not a yes.
        assert!(may(&read(r#"{"ai":7}"#), Job::Read).is_err());
    }

    #[test]
    fn every_service_can_be_shut_in() {
        for id in chosen::EVERY {
            let can = services::of(id, None).can();
            assert!(can.form && can.locked, "{id:?}");
        }
    }

    #[test]
    fn the_door_is_shut_until_it_knows_your_settings() {
        let asked = ask(Work::Read, Place::Nowhere, "k", "q", "s", "{}");
        assert_eq!(asked, Err("Sift has not found its settings yet".into()));
    }

    #[test]
    fn turning_it_off_counts_from_the_next_question() {
        let name = format!("sift-door-{}.json", std::process::id());
        let file = std::env::temp_dir().join(name);
        let says = |text: &str| {
            std::fs::write(&file, text).unwrap();
            settings(Some(&file)).map(|c| c.reading)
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
            let done = through(&service, &at(place)).unwrap_err();
            assert!(done.contains(missing), "{done}");
            assert_eq!(service.1.get(), 0);
        }
        // It does not have to read a folder when there is none.
        assert!(through(&other(true, false, true), &at(Place::Nowhere)).is_ok());
    }
}
