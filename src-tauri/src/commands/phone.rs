//! The phone page: pairing, what goes into the bag, and the answers that came back.

use crate::{
    app::{log, ours},
    feature,
    phone::{self, Answer, Code, Packed, Paired, Phones, ReadPr, Yes},
    store::Store,
};
use serde::Serialize;
use serde_json::json;
use std::{
    process::Command,
    thread,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, State};

feature![
    phone_state,
    phone_certificate,
    phone_code,
    phone_unpair,
    phone_pack,
    phone_answers,
    phone_took,
    phone_yes
];

fn seconds(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

#[derive(Serialize)]
struct Pairing {
    digits: String,
    /// In seconds.
    until: u64,
}
#[derive(Serialize)]
struct PhoneState {
    phones: Vec<Paired>,
    /// Null until there is a certificate for the name this Mac has now.
    address: Option<String>,
    print: Option<String>,
    pairing: Option<Pairing>,
    problem: Option<String>,
}

#[tauri::command(async)]
fn phone_state(
    app: AppHandle,
    store: State<'_, Store>,
    state: State<'_, Phones>,
) -> Result<PhoneState, String> {
    let address = phone::address(&app);
    let code = state.code.lock().unwrap();
    Ok(PhoneState {
        phones: store.phones()?,
        problem: address.as_ref().err().cloned().or_else(|| state.problem()),
        address: address.ok().flatten(),
        print: phone::print(&app),
        pairing: code.as_ref().filter(|c| c.holds()).map(|c| Pairing {
            digits: c.digits.clone(),
            until: seconds(c.until),
        }),
    })
}

/// Shows the file in Finder, from where you send it to the phone yourself. Sent over the network by Sift, someone in
/// between could swap it.
#[tauri::command(async)]
fn phone_certificate(app: AppHandle) -> Result<(), String> {
    let file = phone::certificate(&app)?;
    Command::new("/usr/bin/open")
        .arg("-R")
        .arg(file)
        .status()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn phone_code(app: AppHandle, state: State<'_, Phones>) -> Result<(), String> {
    phone::certificate(&app)?;
    *state.code.lock().unwrap() = Some(Code::new()?);
    phone::settle(&app);
    if let Some(problem) = state.problem() {
        return Err(problem);
    }
    thread::spawn(move || {
        thread::sleep(Code::lasts());
        phone::settle(&app);
    });
    Ok(())
}

#[tauri::command(async)]
fn phone_unpair(app: AppHandle, store: State<'_, Store>, id: i64) -> Result<(), String> {
    store.unpair_phone(id)?;
    log(&app, "phone: unpaired");
    phone::settle(&app);
    Ok(())
}

/// `more` counts the PRs without questions, which are not in the bag. `read` are those you answered everything about.
#[tauri::command(async)]
fn phone_pack(
    app: AppHandle,
    state: State<'_, Phones>,
    prs: Vec<Packed>,
    more: usize,
    read: Vec<ReadPr>,
) -> Result<(), String> {
    for pr in prs.iter().map(|p| &p.pr).chain(read.iter().map(|r| &r.pr)) {
        ours(&app, pr)?;
    }
    let bag = json!({ "at": seconds(SystemTime::now()), "prs": prs, "more": more, "read": read });
    state.offers.lock().unwrap().renew(&read);
    *state.bag.lock().unwrap() = Some(bag.to_string());
    Ok(())
}

#[tauri::command(async)]
fn phone_answers(store: State<'_, Store>) -> Result<Vec<Answer>, String> {
    store.new_answers()
}

#[tauri::command(async)]
fn phone_took(store: State<'_, Store>, ids: Vec<String>) -> Result<(), String> {
    store.took_answers(&ids)
}

/// What you approved on the watch. The window gets each one once.
#[tauri::command(async)]
fn phone_yes(state: State<'_, Phones>) -> Vec<Yes> {
    state.offers.lock().unwrap().take()
}
