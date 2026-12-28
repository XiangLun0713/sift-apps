//! Runs one plugin: a function that gets a pull request and gives back what to add to Sift.
//!
//! It runs in a process of its own, which Sift stops when it takes too long. The engine there is only the JavaScript
//! language. It has no files, no network, no other programs and nothing of Sift, because nobody puts them in.
//! One process takes one PR after another, always for the same plugin, and makes a new engine for each.
//! Should the engine have a hole, macOS still keeps a wall around that process.

use super::{
    shape::{Adds, Place, cut, fills},
    wall,
};
use rquickjs::{
    CatchResultExt, CaughtError, Context, Ctx, Function, Object, Runtime, Value as Js,
    function::This,
};
use serde_json::Value;
use std::{
    io::{self, BufRead, BufReader, Read, Write},
    process::{Child, Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

/// Sift starts itself with this to run a plugin.
const ARG: &str = "--run-plugin";
/// In front of each answer, which has one line of its own.
const MARK: &str = "plugin-answer ";
const TIME: Duration = Duration::from_millis(500);
/// A few of the engine's own loops never look at the clock, so then the whole process is stopped.
const LAST: Duration = Duration::from_secs(3);
const MEMORY: usize = 64 << 20;
const STACK: usize = 512 << 10;
const MOST_OUT: u64 = 4 << 20;

/// Goes up when the same plugin could say something else about the same PR, so that kept answers are not used again.
pub const VERSION: u32 = 3;
/// What a plugin gets in place of a PR when it is only asked which places it fills.
const NO_PR: &str = "null";
const LETTERS: usize = 300;

const TOO_LONG: &str = "Stopped, because it took too long. A plugin gets half a second.";
const TOO_BIG: &str = "Stopped, because it used too much memory.";
const NO_ANSWER: &str = "The plugin stopped without an answer.";
const NO_START: &str = "Sift could not start the plugin";
const NO_PLUGIN: &str = "A plugin is one function, such as pr => [{ text: pr.title }], or an object with fills and run.";
const NO_WALL: &str =
    "Not run, because macOS did not lock the plugin in. Quit Sift and open it again.";

pub type Answer = Result<Adds, String>;

/// Whether it would say the same next time. A busy Mac can stop a plugin that is fine.
pub fn is_final<T>(said: &Result<T, String>) -> bool {
    !matches!(said, Err(why) if [TOO_LONG, TOO_BIG, NO_ANSWER, NO_WALL].contains(&&**why) || why.starts_with(NO_START))
}

/// Whether it ran out of time on this PR.
pub fn ran_out<T>(said: &Result<T, String>) -> bool {
    matches!(said, Err(why) if why == TOO_LONG)
}

/// What went wrong, with the line in the plugin when the engine knows it.
fn problem(e: CaughtError) -> String {
    let (said, stack) = match e {
        CaughtError::Exception(e) => (e.message(), e.stack()),
        CaughtError::Value(v) => (v.as_string().and_then(|s| s.to_string().ok()), None),
        CaughtError::Error(e) => (Some(e.to_string()), None),
    };
    let said = said.unwrap_or_else(|| "It threw something that is not an error".into());
    if said == "out of memory" {
        return TOO_BIG.into();
    }
    let said = cut(&said, LETTERS);
    let line: Option<String> = stack.as_deref().and_then(|s| {
        let (_, after) = s.split_once("eval_script:")?;
        let n: String = after.chars().take_while(char::is_ascii_digit).collect();
        (!n.is_empty()).then_some(n)
    });
    match line {
        Some(n) => format!("Line {n}: {said}"),
        None => said,
    }
}

fn json<'js>(js: &Ctx<'js>, v: Js<'js>) -> Result<String, String> {
    let json = js.json_stringify(v).catch(js).map_err(problem)?;
    Ok(json.and_then(|s| s.to_string().ok()).unwrap_or_default())
}

/// The function to call, what it belongs to, and the places it fills. A plugin that is only a function fills its panel.
type Made<'js> = (Function<'js>, Option<(Object<'js>, Vec<Place>)>);
fn made<'js>(js: &Ctx<'js>, code: &str) -> Result<Made<'js>, String> {
    let code = code.trim_end().trim_end_matches(';');
    // The end stands on a line of its own, in case the last line is a comment.
    let made: Js = js.eval(format!("({code}\n)")).catch(js).map_err(problem)?;
    if let Some(run) = made.as_function() {
        return Ok((run.clone(), None));
    }
    let all = made.into_object().ok_or(NO_PLUGIN)?;
    let get = |name: &str| all.get::<_, Js>(name).catch(js).map_err(problem);
    let run = get("run")?.into_function().ok_or(NO_PLUGIN)?;
    let places = fills(&json(js, get("fills")?)?)?;
    Ok((run, Some((all, places))))
}

fn answer<'js>(js: &Ctx<'js>, code: &str, pr: &str) -> Answer {
    let (run, places) = made(js, code)?;
    if pr == NO_PR {
        let fills = places.map_or_else(|| vec![Place::Panel], |(_, fills)| fills);
        return Ok(Adds {
            fills,
            ..Adds::default()
        });
    }
    let pr = js.json_parse(pr).catch(js).map_err(problem)?;
    let given = |v: rquickjs::Result<Js<'js>>| json(js, v.catch(js).map_err(problem)?);
    match places {
        None => Adds::of_panel(&given(run.call((pr,)))?),
        Some((all, fills)) => Adds::of_places(fills, &given(run.call((This(all), pr)))?),
    }
}

/// The engine that a plugin runs in, with its limits.
fn engine() -> rquickjs::Result<(Runtime, Context)> {
    let js = Runtime::new()?;
    js.set_memory_limit(MEMORY);
    js.set_max_stack_size(STACK);
    let start = Instant::now();
    js.set_interrupt_handler(Some(Box::new(move || start.elapsed() > TIME)));
    let context = Context::full(&js)?;
    Ok((js, context))
}

/// `pr` is JSON. Everything is made new here and gone afterwards, so nothing gets from one PR to the next.
fn run_here(code: &str, pr: &str) -> Answer {
    let start = Instant::now();
    let (_js, context) = engine().map_err(|e| e.to_string())?;
    let said = context.with(|js| answer(&js, code, pr));
    if said.is_err() && start.elapsed() > TIME {
        return Err(TOO_LONG.into());
    }
    said
}

/// True when this process was started to run one plugin. It has then done so, and must not start the app.
pub fn ran_as_child() -> bool {
    let asked = std::env::args().nth(1).is_some_and(|a| a == ARG);
    if asked {
        child();
    }
    asked
}

fn say(answer: &Answer) -> io::Result<()> {
    let line = serde_json::to_string(answer).unwrap_or_default();
    writeln!(io::stdout(), "\n{MARK}{line}")
}

/// The first line it reads is the code, and each one after that a PR.
fn child() {
    // Here and not where the process is started, so that nobody can start one without it.
    if !wall::up() {
        let _ = say(&Err(NO_WALL.into()));
        return;
    }
    let mut lines = io::stdin().lines().map_while(Result::ok);
    let Some(code) = lines
        .next()
        .and_then(|l| serde_json::from_str::<String>(&l).ok())
    else {
        return;
    };
    for pr in lines {
        if say(&run_here(&code, &pr)).is_err() {
            return;
        }
    }
}

/// The program that runs plugins: Sift itself, as a child.
pub fn myself() -> Result<Command, String> {
    let mut c = Command::new(std::env::current_exe().map_err(|e| e.to_string())?);
    c.arg(ARG);
    Ok(c)
}

/// A process that waits for the next PR. It is stopped when this goes away.
struct Running {
    child: Child,
    to: mpsc::Sender<String>,
    said: mpsc::Receiver<Answer>,
}

impl Running {
    fn start(mut program: Command, code: &str) -> Result<Self, String> {
        let mut child = program
            .env_clear()
            .current_dir("/")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("{NO_START}: {e}"))?;
        let (input, output) = (child.stdin.take(), child.stdout.take());
        let (to, lines) = mpsc::channel::<String>();
        let (tell, said) = mpsc::channel();
        // Apart from here, because a process that hangs neither reads nor writes.
        thread::spawn(move || {
            let Some(mut input) = input else { return };
            for line in lines {
                if writeln!(input, "{line}").is_err() {
                    return;
                }
            }
        });
        thread::spawn(move || {
            let Some(output) = output else { return };
            let mut output = BufReader::new(output);
            loop {
                let mut line = String::new();
                let read = output.by_ref().take(MOST_OUT).read_line(&mut line);
                if !matches!(read, Ok(1..)) {
                    return;
                }
                let answer = (line.strip_prefix(MARK)).and_then(|l| serde_json::from_str(l).ok());
                if answer.is_some_and(|a| tell.send(a).is_err()) {
                    return;
                }
            }
        });
        let _ = to.send(serde_json::to_string(code).map_err(|e| e.to_string())?);
        Ok(Self { child, to, said })
    }

    /// An error means that the process is of no more use.
    fn ask(&self, pr: String) -> Result<Answer, &'static str> {
        let _ = self.to.send(pr);
        self.said.recv_timeout(LAST).map_err(|e| match e {
            mpsc::RecvTimeoutError::Timeout => TOO_LONG,
            mpsc::RecvTimeoutError::Disconnected => NO_ANSWER,
        })
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// One plugin, ready for any number of PRs. Its process starts with the first of them, and again after one that hangs.
pub struct Runner<'a, P> {
    code: &'a str,
    program: P,
    running: Option<Running>,
}

impl<'a, P: Fn() -> Result<Command, String>> Runner<'a, P> {
    pub fn new(code: &'a str, program: P) -> Self {
        Self {
            code,
            program,
            running: None,
        }
    }

    fn ask(&mut self, pr: String) -> Answer {
        let running = match self.running.take() {
            Some(r) => r,
            None => Running::start((self.program)()?, self.code)?,
        };
        let said = running.ask(pr)?;
        // Without a wall it has ended, after saying so.
        if !matches!(&said, Err(why) if why == NO_WALL) {
            self.running = Some(running);
        }
        said
    }

    pub fn run(&mut self, pr: &Value) -> Answer {
        Ok(self.ask(pr.to_string())?.fit(pr))
    }

    /// The places it fills. It is not given a PR for this, and its function is not called.
    pub fn fills(&mut self) -> Result<Vec<Place>, String> {
        Ok(self.ask(NO_PR.into())?.fills)
    }
}

#[cfg(test)]
#[path = "engine_tests.rs"]
pub mod tests;
