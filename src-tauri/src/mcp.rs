//! The door for other AIs: a server for the Model Context Protocol, which an AI session starts as `sift --mcp <key>`.
//! It reads the database and can leave a suggestion there. It has no way to GitHub, and no tool that approves, posts or
//! merges, because an AI cannot be talked into using something that does not exist.

use crate::{config::Config, store::Store};
use serde_json::{Value, json};
use std::{
    io::{BufRead, Write},
    path::PathBuf,
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};

mod changed;
mod proof;
mod tools;

/// The protocol says its version in every request since this one.
const NOW: &str = "2026-07-28";
/// Before that, a session began with a handshake.
const BEFORE: [&str; 3] = ["2025-11-25", "2025-06-18", "2025-03-26"];
const ABOUT: &str = "Reads the pull request queue of the person at this Mac, and hands in review comments that they keep or drop in Sift. It can also ask them to allow something. It cannot approve, post or merge, and nothing reaches GitHub until they send it themselves.";

/// Who is asking, and where Sift keeps what it knows. The settings are read for each question, so a change counts at once.
pub struct Desk {
    store: Store,
    config: PathBuf,
    key: String,
    patience: Duration,
}

pub fn asked_for(args: impl Iterator<Item = String>) -> Option<String> {
    let mut rest = args.skip_while(|a| a != "--mcp");
    // Without a key it must not open a window either. It is told that nobody knows it.
    rest.next().map(|_| rest.next().unwrap_or_default())
}

/// Answers one session until it ends. Everything it needs is in the folder of the app, so the window may be closed.
pub fn run(key: String) {
    let folder = std::env::home_dir()
        .unwrap_or_default()
        .join("Library/Application Support/dev.sift.desktop");
    let file = folder.join("sift.db");
    // Opening it would make an empty one.
    let store = (file.exists().then(|| Store::open(&file))).and_then(Result::ok);
    let Some(store) = store else {
        eprintln!("Sift has no database that can be read. Start Sift once, then try again.");
        std::process::exit(1);
    };
    let desk = Desk {
        store,
        config: folder.join("config.json"),
        key,
        patience: Duration::from_secs(25),
    };
    serve(&desk, std::io::stdin().lock(), std::io::stdout().lock());
}

/// Tells the window when a session has written something.
pub fn watch(app: AppHandle) {
    thread::spawn(move || {
        let mut before = app.state::<Store>().written_elsewhere();
        loop {
            thread::sleep(Duration::from_secs(3));
            let now = app.state::<Store>().written_elsewhere();
            if now != before {
                before = now;
                let _ = app.emit("suggested", ());
            }
        }
    });
}

/// One message on each line, both ways.
fn serve(desk: &Desk, from: impl BufRead, mut to: impl Write) {
    for line in from.lines() {
        let Ok(line) = line else { return };
        if line.trim().is_empty() {
            continue;
        }
        let reply = match serde_json::from_str::<Value>(&line) {
            Ok(message) => answer(desk, &message),
            Err(_) => Some(failed(&Value::Null, -32700, "This is not JSON", None)),
        };
        if let Some(reply) = reply
            && writeln!(to, "{reply}").and_then(|()| to.flush()).is_err()
        {
            return;
        }
    }
}

fn failed(id: &Value, code: i64, message: &str, data: Option<Value>) -> Value {
    let mut error = json!({ "code": code, "message": message });
    if let Some(data) = data {
        error["data"] = data;
    }
    json!({ "jsonrpc": "2.0", "id": id, "error": error })
}

/// Nothing for a message that expects no answer.
fn answer(desk: &Desk, message: &Value) -> Option<Value> {
    let (id, method) = (message.get("id")?, message["method"].as_str()?);
    let params = &message["params"];
    let version = &params["_meta"]["io.modelcontextprotocol/protocolVersion"];
    if !version.is_null() && version != NOW {
        let data = json!({ "supported": [NOW], "requested": version });
        return Some(failed(
            id,
            -32022,
            "Unsupported protocol version",
            Some(data),
        ));
    }
    let me = json!({ "name": "sift", "version": env!("CARGO_PKG_VERSION") });
    let done = match method {
        "server/discover" => Ok(json!({
            "supportedVersions": [NOW], "capabilities": { "tools": {} }, "instructions": ABOUT,
            "ttlMs": 3_600_000, "cacheScope": "private",
        })),
        "initialize" => {
            let asked = params["protocolVersion"].as_str().unwrap_or_default();
            let version = BEFORE.iter().find(|v| **v == asked).unwrap_or(&BEFORE[0]);
            Ok(json!({
                "protocolVersion": version, "capabilities": { "tools": {} }, "serverInfo": me, "instructions": ABOUT,
            }))
        }
        "ping" => Ok(json!({})),
        "tools/list" => {
            Ok(json!({ "tools": tools::list(), "ttlMs": 3_600_000, "cacheScope": "private" }))
        }
        "tools/call" => call(desk, params),
        _ => Err((-32601, format!("Sift does not know the method {method}"))),
    };
    Some(match done {
        Ok(mut result) => {
            result["resultType"] = "complete".into();
            result["_meta"] = json!({ "io.modelcontextprotocol/serverInfo": me });
            json!({ "jsonrpc": "2.0", "id": id, "result": result })
        }
        Err((code, message)) => failed(id, code, &message, None),
    })
}

/// What goes wrong inside a tool is told to the AI, so that it can do better.
fn call(desk: &Desk, params: &Value) -> Result<Value, (i64, String)> {
    let name = params["name"].as_str().unwrap_or_default();
    let run = tools::find(name).ok_or((-32602, format!("Sift has no tool called {name}")))?;
    let said = admit(desk).and_then(|guest| run(&guest, &params["arguments"]));
    let (text, wrong) = match said {
        Ok(value) => (value.to_string(), false),
        Err(why) => (why, true),
    };
    Ok(json!({ "content": [{ "type": "text", "text": text }], "isError": wrong }))
}

/// Looks up who holds the key, and what they may see now: only repositories you allow in Sift, of
/// the owners you gave to this AI.
fn admit(desk: &Desk) -> Result<tools::Guest<'_>, String> {
    let door = desk.store.door(&desk.key)?.ok_or(
        "Sift does not know this connection. They can turn it on in Sift, under Settings, AI sessions, and use the command shown there",
    )?;
    let chosen = Config::load(&desk.config)?;
    let owners: Vec<String> = (door.owners.iter().filter(|o| chosen.names_owner(o)))
        .cloned()
        .collect();
    if owners.is_empty() {
        return Err(format!(
            "{} is off. They can turn it on in Sift, under Settings, AI sessions",
            door.name
        ));
    }
    Ok(tools::Guest {
        store: &desk.store,
        door,
        owners,
        chosen,
        patience: desk.patience,
    })
}

#[cfg(test)]
mod tests;
