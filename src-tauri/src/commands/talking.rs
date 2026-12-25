//! What you say on a PR: reviews, replies, comments and reactions.

use crate::{
    app::{ours, sent},
    feature, github,
    pr::PrRef,
    threads, write,
};
use tauri::AppHandle;

feature![review, reply, resolve, talk, say, react, apply_suggestion];

#[tauri::command(async)]
fn review(app: AppHandle, pr: PrRef, review: write::Review) -> Result<(), String> {
    ours(&app, &pr)?;
    sent(
        &app,
        &format!("review on {pr}"),
        write::review(&pr, &review),
    )
}

#[tauri::command(async)]
fn reply(app: AppHandle, pr: PrRef, thread: String, body: String) -> Result<(), String> {
    ours(&app, &pr)?;
    sent(
        &app,
        &format!("reply on {pr}"),
        write::reply(&thread, &body),
    )
}

#[tauri::command(async)]
fn resolve(app: AppHandle, pr: PrRef, thread: String) -> Result<(), String> {
    ours(&app, &pr)?;
    sent(&app, &format!("resolve on {pr}"), write::resolve(&thread))
}

#[tauri::command(async)]
fn talk(app: AppHandle, pr: PrRef) -> Result<threads::Talk, String> {
    ours(&app, &pr)?;
    threads::talk(&pr)
}

#[tauri::command(async)]
fn say(
    app: AppHandle,
    pr: PrRef,
    text: String,
    images: Vec<github::Image>,
) -> Result<String, String> {
    ours(&app, &pr)?;
    let done = threads::say(&pr, &text, &images);
    sent(
        &app,
        &format!("comment on {pr} with {} pictures", images.len()),
        done.as_ref().map(|_| ()).map_err(String::clone),
    )?;
    done
}

#[tauri::command(async)]
fn react(
    app: AppHandle,
    pr: PrRef,
    comment: String,
    content: String,
    on: bool,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = threads::react(&comment, &content, on);
    sent(&app, &format!("reaction on {pr}"), done)
}

#[tauri::command(async)]
fn apply_suggestion(
    app: AppHandle,
    pr: PrRef,
    comment: String,
    commit: String,
    text: String,
) -> Result<(), String> {
    ours(&app, &pr)?;
    let done = threads::apply(&pr, &comment, &commit, &text);
    sent(&app, &format!("suggested change on {pr}"), done)
}
