//! What the interface can ask for. Each feature lists its own commands with `feature!`, in the file that
//! holds them, and has one line here.

use crate::{allowed, terminal, who};
use tauri::{Manager, Wry, ipc::Invoke};

mod checks;
mod doors;
mod drafting;
mod guess;
mod judgement;
mod own;
mod questions;
mod queue;
mod reading;
mod search;
mod sift;
mod talking;
mod uses;
mod weigh;
mod work;

pub struct Feature {
    pub commands: &'static [&'static str],
    pub run: fn(Invoke<Wry>) -> bool,
}

const FEATURES: &[Feature] = &[
    checks::FEATURE,
    doors::FEATURE,
    drafting::FEATURE,
    guess::FEATURE,
    judgement::FEATURE,
    own::FEATURE,
    questions::FEATURE,
    queue::FEATURE,
    reading::FEATURE,
    search::FEATURE,
    sift::FEATURE,
    crate::browser::FEATURE,
    talking::FEATURE,
    uses::FEATURE,
    weigh::FEATURE,
    work::FEATURE,
    crate::after::FEATURE,
    crate::clash::FEATURE,
    crate::hear::FEATURE,
    crate::links::FEATURE,
    crate::market::FEATURE,
    crate::market::picture::FEATURE,
    crate::market::send::FEATURE,
    crate::menu::FEATURE,
    crate::open::FEATURE,
    crate::open::stack::FEATURE,
    crate::pet::FEATURE,
    crate::plans::FEATURE,
    crate::plugins::FEATURE,
    crate::places::FEATURE,
    crate::puzzle::FEATURE,
    crate::quiet::FEATURE,
    crate::report::FEATURE,
    crate::repos::FEATURE,
    crate::setup::FEATURE,
    crate::dock::FEATURE,
    crate::solid::FEATURE,
    crate::stacks::FEATURE,
    terminal::FEATURE,
    terminal::typed::FEATURE,
    terminal::page::FEATURE,
    crate::update::FEATURE,
];

/// Lists the commands of a feature. `bun run check` fails for a command that is on no list.
#[macro_export]
macro_rules! feature {
    ($($command:ident),+ $(,)?) => {
        pub const FEATURE: $crate::commands::Feature = $crate::commands::Feature {
            commands: &[$(stringify!($command)),+],
            run: tauri::generate_handler![$($command),+],
        };
    };
}

#[cfg(test)]
pub fn names() -> Vec<&'static str> {
    FEATURES.iter().flat_map(|f| f.commands).copied().collect()
}

/// False for a command that no feature has, or that this window may not use. Tauri then refuses it.
pub fn run(invoke: Invoke<Wry>) -> bool {
    let name = invoke.message.command();
    if !who::may_use(invoke.message.webview_ref().label(), name) {
        return false;
    }
    let app = invoke.message.webview_ref().app_handle();
    let why = allowed::refusal(app, invoke.message.payload());
    if let Some(why) = why.or_else(|| terminal::refusal(app, name)) {
        invoke.resolver.reject(why);
        return true;
    }
    match FEATURES.iter().find(|f| f.commands.contains(&name)) {
        Some(feature) => (feature.run)(invoke),
        None => false,
    }
}
