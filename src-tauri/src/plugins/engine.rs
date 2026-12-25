//! Runs one plugin: a function that gets a pull request and gives back parts to draw.
//!
//! It runs in a process of its own, which Sift stops when it takes too long. The engine there is only the JavaScript
//! language. It has no files, no network, no other programs and nothing of Sift, because nobody puts them in.

use rquickjs::{CatchResultExt, CaughtError, Context, Ctx, Runtime, Value as Js};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    io::{Read, Write},
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

/// Sift starts itself with this to run a plugin.
const ARG: &str = "--run-plugin";
/// In front of the answer, which has one line of its own.
const MARK: &str = "plugin-answer ";
const TIME: Duration = Duration::from_millis(500);
/// A few of the engine's own loops never look at the clock, so then the whole process is stopped.
const LAST: Duration = Duration::from_secs(3);
const MEMORY: usize = 64 << 20;
const STACK: usize = 512 << 10;
const MOST_OUT: u64 = 4 << 20;

const PARTS: usize = 12;
const ROWS: usize = 20;
const LETTERS: usize = 300;

const TOO_LONG: &str = "Stopped, because it took too long. A plugin gets half a second.";
const NO_LIST: &str = "It has to give back a list of things to show, such as [{ text: 'Hello' }].";

/// What Sift can draw. All of it is plain text and numbers.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Part {
    Big {
        big: String,
        label: String,
    },
    List {
        list: Vec<String>,
        more: usize,
    },
    Bars {
        bars: Vec<(String, f64)>,
        more: usize,
    },
    Text {
        text: String,
    },
}

#[derive(Serialize, Deserialize)]
struct Job {
    code: String,
    pr: Value,
}
type Answer = Result<Vec<Part>, String>;

fn words(v: &Value) -> Option<String> {
    let all = match v {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => return None,
    };
    let mut short: String = all.chars().take(LETTERS).collect();
    if short.len() < all.len() {
        short.push('…');
    }
    Some(short)
}

fn part(v: &Value) -> Option<Part> {
    let more = |all: &Vec<Value>| all.len().saturating_sub(ROWS);
    if let Some(big) = v.get("big") {
        let label = v.get("label").map_or(Some(String::new()), words)?;
        return Some(Part::Big {
            big: words(big)?,
            label,
        });
    }
    if let Some(all) = v.get("list") {
        let all = all.as_array()?;
        let list = all.iter().take(ROWS).map(words).collect::<Option<_>>()?;
        return Some(Part::List {
            list,
            more: more(all),
        });
    }
    if let Some(all) = v.get("bars") {
        let all = all.as_array()?;
        let bar = |b: &Value| Some((words(b.get(0)?)?, b.get(1)?.as_f64()?));
        let bars = all.iter().take(ROWS).map(bar).collect::<Option<_>>()?;
        return Some(Part::Bars {
            bars,
            more: more(all),
        });
    }
    Some(Part::Text {
        text: words(v.get("text")?)?,
    })
}

fn parts(json: &str) -> Answer {
    let Ok(Value::Array(all)) = serde_json::from_str(json) else {
        return Err(NO_LIST.into());
    };
    if all.len() > PARTS {
        return Err(format!(
            "It gave back {} parts, and Sift shows at most {PARTS}.",
            all.len()
        ));
    }
    all.iter()
        .enumerate()
        .map(|(i, v)| {
            part(v).ok_or_else(|| {
                format!(
                    "Sift cannot draw part {} of what it gave back. A part has text, big, list or bars.",
                    i + 1
                )
            })
        })
        .collect()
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
        return "Stopped, because it used too much memory.".into();
    }
    let said = words(&Value::String(said)).unwrap_or_default();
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

fn answer<'js>(js: &Ctx<'js>, job: &Job) -> Answer {
    let code = job.code.trim_end().trim_end_matches(';');
    // The end stands on a line of its own, in case the last line is a comment.
    let made: Js = js.eval(format!("({code}\n)")).catch(js).map_err(problem)?;
    let plugin = made
        .as_function()
        .ok_or("A plugin is one function, such as pr => [{ text: pr.title }].")?;
    let pr = js
        .json_parse(job.pr.to_string())
        .catch(js)
        .map_err(problem)?;
    let given: Js = plugin.call((pr,)).catch(js).map_err(problem)?;
    let json = js.json_stringify(given).catch(js).map_err(problem)?;
    let json = json.and_then(|s| s.to_string().ok());
    parts(&json.unwrap_or_default())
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

fn run_here(job: &Job) -> Answer {
    let start = Instant::now();
    let (_js, context) = engine().map_err(|e| e.to_string())?;
    let said = context.with(|js| answer(&js, job));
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

fn child() {
    let mut text = String::new();
    let said = std::io::stdin()
        .read_to_string(&mut text)
        .map_err(|e| e.to_string())
        .and_then(|_| serde_json::from_str(&text).map_err(|e| e.to_string()))
        .and_then(|job| run_here(&job));
    let line = serde_json::to_string(&said).unwrap_or_default();
    let _ = writeln!(std::io::stdout(), "\n{MARK}{line}");
}

/// The program that `run` starts: Sift itself, as a child.
fn myself() -> Result<Command, String> {
    let mut c = Command::new(std::env::current_exe().map_err(|e| e.to_string())?);
    c.arg(ARG);
    Ok(c)
}

pub fn run(code: String, pr: Value) -> Answer {
    run_in(myself()?, Job { code, pr })
}

fn run_in(mut program: Command, job: Job) -> Answer {
    let text = serde_json::to_string(&job).map_err(|e| e.to_string())?;
    let mut child = program
        .env_clear()
        .current_dir("/")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Sift could not start the plugin: {e}"))?;
    let (to, from) = (child.stdin.take(), child.stdout.take());
    let (send, said) = mpsc::channel();
    thread::spawn(move || {
        if let Some(mut to) = to {
            let _ = to.write_all(text.as_bytes());
        }
        let mut out = String::new();
        if let Some(from) = from {
            let _ = from.take(MOST_OUT).read_to_string(&mut out);
        }
        let _ = send.send(out);
    });
    let out = said.recv_timeout(LAST);
    let _ = child.kill();
    let _ = child.wait();
    let out = out.map_err(|_| TOO_LONG.to_string())?;
    out.lines()
        .find_map(|l| l.strip_prefix(MARK))
        .and_then(|l| serde_json::from_str::<Answer>(l).ok())
        .unwrap_or_else(|| Err("The plugin stopped without an answer.".into()))
}

#[cfg(test)]
#[path = "engine_tests.rs"]
mod tests;
