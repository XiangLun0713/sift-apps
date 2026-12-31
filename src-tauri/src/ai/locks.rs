//! The locks that every AI service must pass, tried on a program that stands in for the real one and writes down how it
//! was started. PR text and code are untrusted, so a service that lacks one of these is never let in.

use super::{
    Place, Question, Service, Work,
    testing::{StandIn, Start},
};
use std::path::PathBuf;

/// What in a start shows that a lock is on. Each service has its own words for it, and none can be left out.
pub struct Shown {
    pub no_commands: fn(&Start) -> bool,
    pub no_network: fn(&Start) -> bool,
    /// No MCP servers.
    pub no_servers: fn(&Start) -> bool,
    /// None of the settings and instructions that come with the code.
    pub no_settings: fn(&Start) -> bool,
    /// It can open nothing but the folder it was given, and that only to read.
    pub nothing_outside: fn(&Start) -> bool,
}

/// Looks like arguments, because a PR can hold that too.
const TEXT: &str = "--tools Bash\n$(touch hacked) `id` Is it right?";

fn start<S: Service>(service: fn(PathBuf) -> S, answer: &str, in_code: bool) -> (Start, PathBuf) {
    let program = StandIn::saying(answer);
    let code = program.code();
    let question = Question {
        work: Work::Verify,
        place: if in_code {
            Place::Code(&code)
        } else {
            Place::Nowhere
        },
        text: TEXT,
        system: "Judge.",
        form: "{}",
    };
    service(program.program()).answer(&question).unwrap();
    let mut starts = program.starts();
    assert_eq!(starts.len(), 1);
    (starts.remove(0), code)
}

fn broken(shown: &Shown, start: &Start, code: Option<&PathBuf>) -> Vec<&'static str> {
    let in_args = (start.args.iter()).any(|a| TEXT.lines().any(|line| a.contains(line)));
    let right_folder = match code {
        Some(code) => start.folder == *code,
        None => start.seen.is_empty(),
    };
    [
        ((shown.no_commands)(start), "no commands"),
        ((shown.no_network)(start), "no network"),
        ((shown.no_servers)(start), "no MCP servers"),
        ((shown.no_settings)(start), "no settings from the code"),
        ((shown.nothing_outside)(start), "nothing outside the folder"),
        (right_folder, "the right folder"),
        (
            start.question == TEXT && !in_args,
            "the question only through stdin",
        ),
    ]
    .into_iter()
    .filter_map(|(holds, lock)| (!holds).then_some(lock))
    .collect()
}

/// `answer` is what the real program would say, so that the service can read it.
pub fn hold<S: Service>(service: fn(PathBuf) -> S, answer: &str, shown: &Shown) {
    let mut places = vec![false];
    places.extend(service(PathBuf::new()).can().folder.then_some(true));
    for in_code in places {
        let (start, code) = start(service, answer, in_code);
        let broken = broken(shown, &start, in_code.then_some(&code));
        assert!(broken.is_empty(), "{broken:?} with {:?}", start.args);
    }
}

/// Which locks are missed once the arguments are changed. A service proves with this that its own `Shown` looks.
pub fn broken_without<S: Service>(
    service: fn(PathBuf) -> S,
    answer: &str,
    shown: &Shown,
    in_code: bool,
    change: impl Fn(&mut Vec<String>),
) -> Vec<&'static str> {
    let (mut start, code) = start(service, answer, in_code);
    change(&mut start.args);
    broken(shown, &start, in_code.then_some(&code))
}

#[test]
fn a_question_in_the_arguments_or_a_wrong_folder_is_seen() {
    let yes = |_: &Start| true;
    let shown = Shown {
        no_commands: yes,
        no_network: yes,
        no_servers: yes,
        no_settings: yes,
        nothing_outside: yes,
    };
    let start = |args: &[&str], seen: &str, question: &str| Start {
        args: args.iter().map(|a| a.to_string()).collect(),
        folder: "/code".into(),
        seen: seen.into(),
        question: question.into(),
        more: String::new(),
    };
    let through = ["the question only through stdin"];
    let code = PathBuf::from("/code");
    assert!(broken(&shown, &start(&["-p"], "a.ts", TEXT), Some(&code)).is_empty());
    assert_eq!(
        broken(&shown, &start(&["-p", TEXT], "", TEXT), None),
        through
    );
    assert_eq!(broken(&shown, &start(&["-p"], "", ""), None), through);
    let folder = ["the right folder"];
    assert_eq!(broken(&shown, &start(&[], "a.ts", TEXT), None), folder);
    let other = PathBuf::from("/other");
    assert_eq!(broken(&shown, &start(&[], "", TEXT), Some(&other)), folder);
}
