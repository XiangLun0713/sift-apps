use super::*;
use crate::plugins::shape::{Mark, NO_LIST, Part, Shows};
use rquickjs::Promise;
use serde_json::json;
use std::ffi::OsStr;

const CHILD: &str = "SIFT_TEST_PLUGIN";

/// For the tests of one plugin: what it says, without a process of its own.
pub fn here(code: &str, pr: &Value) -> Answer {
    Ok(run_here(code, &pr.to_string())?.fit(pr))
}
fn try_it(code: &str) -> Answer {
    let pr = json!({ "id": 7, "title": "Tidy", "files": [{ "path": "a.ts", "added": ["x"], "addedAt": [1], "removed": [] }] });
    run_here(code, &pr.to_string())
}
/// What it shows in its own panel.
fn panel(code: &str) -> Vec<Part> {
    let said = try_it(code).unwrap();
    assert_eq!((said.fills, said.problems), (vec![Place::Panel], vec![]));
    said.panel
}
fn plain(shows: Shows) -> Part {
    Part { shows, at: None }
}
fn wrong(code: &str) -> String {
    try_it(code).unwrap_err()
}

#[test]
fn a_pull_request_goes_in_and_parts_come_out() {
    let said = panel(
        "pr => [{ big: pr.files.length, label: 'files' }, { text: pr.title },\n{ list: pr.files.map(f => f.path) }, { bars: [['a', 2]] }];\n",
    );
    let text = |s: &str| s.to_string();
    let shows = [
        Shows::Big {
            big: text("1"),
            label: text("files"),
        },
        Shows::Text { text: text("Tidy") },
        Shows::List {
            list: vec![text("a.ts")],
            more: 0,
        },
        Shows::Bars {
            bars: vec![(text("a"), 2.0)],
            more: 0,
        },
    ];
    assert_eq!(said, shows.map(plain));
}

#[test]
fn one_that_names_its_places_fills_those() {
    let code = "({
        fills: ['code', 'list', 'code'],
        word: 'no tests',
        run(pr) {
            const [{ path, addedAt }] = pr.files;
            return { list: [this.word], code: [{ path, line: addedAt[0], text: 'Here' }] };
        },
    });";
    let said = try_it(code).unwrap();
    assert_eq!(said.fills, [Place::Code, Place::List]);
    assert_eq!(said.list, ["no tests"]);
    let mark = Mark {
        path: "a.ts".into(),
        line: 1,
        text: "Here".into(),
    };
    assert_eq!(said.code, [mark]);
}

#[test]
fn asking_for_its_places_does_not_call_it() {
    let ask = |code: &str| run_here(code, NO_PR).map(|a| a.fills);
    let code = "({ fills: ['list'], run() { throw new Error('called') } })";
    assert_eq!(ask(code), Ok(vec![Place::List]));
    assert_eq!(ask("() => nope()"), Ok(vec![Place::Panel]));
    for fills in ["[]", "'list'", "['list', 'risk']", "undefined", "[1]"] {
        let said = ask(&format!("({{ fills: {fills}, run: () => ({{}}) }})")).unwrap_err();
        assert!(said.starts_with("In fills"), "{fills}: {said}");
    }
    assert_eq!(ask("({ fills: ['list'] })").unwrap_err(), NO_PLUGIN);
    assert_eq!(
        ask("({ get fills() { while (true) {} }, run() {} })").unwrap_err(),
        TOO_LONG
    );
}

#[test]
fn long_answers_are_cut_and_say_so() {
    let said = panel("() => [{ list: Array(25).fill('x'.repeat(400)) }]");
    let [
        Part {
            shows: Shows::List { list, more },
            ..
        },
    ] = &said[..]
    else {
        panic!("{said:?}")
    };
    assert_eq!((list.len(), *more), (20, 5));
    assert_eq!(list[0].chars().count(), 301);
    assert!(wrong("() => Array(13).fill({ text: 'x' })").contains("at most 12"));
}

#[test]
fn a_mistake_says_what_and_where() {
    assert_eq!(wrong("pr =>\n  nope()"), "Line 2: nope is not defined");
    assert!(wrong("pr => [\n\n}").starts_with("Line 3: "));
    assert_eq!(wrong("() => { throw 'no' }"), "no");
    assert!(wrong("42").starts_with("A plugin is one function"));
    for code in ["() => {}", "() => 'x'", "async () => []"] {
        assert_eq!(wrong(code), NO_LIST, "{code}");
    }
    for code in [
        "() => [{ text: 'a' }, { html: '<b>' }]",
        "() => [{ text: 'a' }, null]",
        "() => [{ text: 'a' }, { bars: [['a', NaN]] }]",
        "() => [{ text: 'a' }, { list: [{}] }]",
    ] {
        assert!(wrong(code).starts_with("Sift cannot draw part 2"), "{code}");
    }
}

/// One PR that gives each plugin that comes or came with Sift something to say, and one that has nothing for them.
#[test]
fn every_example_works() {
    let file = |path: &str, added: &[&str]| {
        let at: Vec<_> = (10..).take(added.len()).collect();
        json!({ "path": path, "added": added, "addedAt": at, "removed": [], "linesMissing": false })
    };
    let pr = json!({ "id": 7, "title": "Tidy", "files": [
        file("src/a.ts", &["const now = Date.now();", "debugger;"]),
        file("db/migrations/1.sql", &["drop table old;"]),
        file("package.json", &[]),
    ] });
    let none = json!({ "id": 8, "title": "Nothing", "files": [] });
    use crate::plugins::{EXAMPLES, MOVED};
    use Place::*;
    let mut filled = Vec::new();
    for (name, code, places) in EXAMPLES.into_iter().chain(MOVED) {
        assert_eq!(run_here(code, NO_PR).unwrap().fills, places, "{name}");
        let said = run_here(code, &pr.to_string()).unwrap().fit(&pr);
        assert_eq!(said.problems, Vec::<String>::new(), "{name}");
        let added = [&said.panel, &said.brief, &said.comments, &said.log].map(Vec::len);
        let all = added.iter().sum::<usize>() + said.list.len() + said.code.len();
        assert!(all > 0, "{name}");
        assert_eq!(said.list.is_empty(), !places.contains(&List), "{name}");
        assert!(run_here(code, &none.to_string()).is_ok(), "{name}");
        filled.extend(places);
    }
    for place in [Panel, Brief, Comments, Log, List, Code] {
        assert!(filled.contains(&place), "{place:?} has no example");
    }
}

/// Everything a plugin can name. A new name here must be looked at before it is allowed.
#[test]
fn there_is_only_the_language_itself() {
    const LANGUAGE: &str = "Object Function Error EvalError RangeError ReferenceError SyntaxError TypeError URIError \
        InternalError AggregateError SuppressedError Iterator Array parseInt parseFloat isNaN isFinite queueMicrotask \
        decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape Infinity NaN undefined eval Number \
        Boolean String Math Reflect Symbol DisposableStack AsyncDisposableStack globalThis BigInt Date RegExp JSON \
        Proxy Map Set WeakMap WeakSet WeakRef FinalizationRegistry ArrayBuffer SharedArrayBuffer Uint8ClampedArray \
        Int8Array Uint8Array Int16Array Uint16Array Int32Array Uint32Array BigInt64Array BigUint64Array Float16Array \
        Float32Array Float64Array DataView Atomics Promise DOMException btoa atob performance";
    let known: Vec<_> = LANGUAGE.split_whitespace().collect();
    let (_js, context) = engine().unwrap();
    let ask = "Reflect.ownKeys(globalThis).filter(k => typeof k === 'string')";
    let names: Vec<String> = context.with(|js| js.eval(ask).unwrap());
    let new: Vec<_> = names
        .iter()
        .filter(|n| !known.contains(&n.as_str()))
        .collect();
    assert!(new.is_empty(), "{new:?}");
}

#[test]
fn no_network_no_files_and_none_of_sifts_commands() {
    for name in [
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "require",
        "process",
        "std",
        "os",
        "Deno",
        "Bun",
        "window",
        "document",
        "localStorage",
        "__TAURI__",
        "__TAURI_INTERNALS__",
        "importScripts",
        "setTimeout",
        "console",
    ] {
        assert_eq!(
            wrong(&format!("() => {name}('x')")),
            format!("Line 1: {name} is not defined")
        );
    }
    // Loading other code is part of the language, so it is there, but finds nothing.
    for from in ["fs", "std", "os", "/etc/hosts", "https://example.com/a.js"] {
        let (_js, context) = engine().unwrap();
        context.with(|js| {
            let load: Promise = js.eval(format!("import('{from}')")).unwrap();
            let said = load.finish::<Js>().catch(&js);
            assert!(
                matches!(said, Err(CaughtError::Exception(_))),
                "{from}: {said:?}"
            );
        });
    }
}

#[test]
fn one_that_never_ends_is_stopped() {
    for code in [
        "() => { while (true) {} }",
        "() => { for (;;) try { while (true) {} } catch {} }",
        "() => /(a+)+$/.test('a'.repeat(40) + 'b')",
        "() => [{ toJSON() { while (true) {} } }]",
    ] {
        assert_eq!(wrong(code), TOO_LONG, "{code}");
    }
    let start = Instant::now();
    assert!(
        wrong("() => { const a = []; for (;;) a.push('x'.repeat(1e6)) }").starts_with("Stopped")
    );
    assert!(wrong("() => { const f = () => f(); f() }").contains("call stack"));
    assert!(start.elapsed() < Duration::from_secs(3));
}

/// Not a test of its own: `as_child` starts it as the process that runs a plugin.
#[test]
fn the_child() {
    if std::env::var_os(CHILD).is_some() {
        child();
    }
}
/// The tests are not Sift, so they start themselves.
pub fn as_child() -> Result<Command, String> {
    let mut program = Command::new("/usr/bin/env");
    program
        .arg(format!("{CHILD}=1"))
        .arg(std::env::current_exe().unwrap())
        .args([
            "--exact",
            "plugins::engine::tests::the_child",
            "--nocapture",
        ]);
    Ok(program)
}
fn in_a_child(code: &str) -> Answer {
    Runner::new(code, as_child).run(&json!({ "title": "Tidy" }))
}
/// The engine sorts this without ever looking at the clock.
pub const STUCK: &str = "const a = []; a.length = 4294967295; a.sort();";

#[test]
fn the_process_of_a_plugin_answers_and_can_be_stopped() {
    let said = in_a_child("pr => [{ text: pr.title }]").unwrap();
    let text = "Tidy".into();
    assert_eq!(said.panel, [plain(Shows::Text { text })]);
    assert!(in_a_child("pr => nope").unwrap_err().contains("nope"));
    let start = Instant::now();
    let stuck = in_a_child(&format!("() => {{ {STUCK} return [] }}"));
    assert_eq!(stuck.unwrap_err(), TOO_LONG);
    assert!(start.elapsed() < LAST + Duration::from_secs(2));
}

/// Dates need the time zone, which macOS keeps in a file that the plugin's process may not read.
#[test]
fn a_date_is_in_your_own_time_zone() {
    let in_kolkata = || {
        let mut program = as_child()?;
        // `env_clear` leaves the arguments of `env` alone.
        let args: Vec<_> = program.get_args().map(OsStr::to_owned).collect();
        program = Command::new(program.get_program());
        program.arg("TZ=Asia/Kolkata").args(args);
        Ok(program)
    };
    let code = "() => [{ big: new Date(0).getHours() }]";
    let said = Runner::new(code, in_kolkata).run(&json!({}));
    let hour = Shows::Big {
        big: "5".into(),
        label: String::new(),
    };
    assert_eq!(said.unwrap().panel, [plain(hour)]);
}

/// macOS puts only one wall around a process, so here Sift's own cannot go up.
#[cfg(target_os = "macos")]
pub fn walled_already() -> Result<Command, String> {
    let program = as_child()?;
    let mut outer = Command::new("/usr/bin/sandbox-exec");
    (outer.args(["-p", "(version 1)(allow default)"]))
        .arg(program.get_program())
        .args(program.get_args());
    Ok(outer)
}

#[cfg(target_os = "macos")]
#[test]
fn without_a_wall_no_plugin_runs() {
    let mut plugin = Runner::new("() => []", walled_already);
    for _ in 0..2 {
        assert_eq!(plugin.run(&json!({})), Err(NO_WALL.into()));
        assert_eq!(plugin.fills(), Err(NO_WALL.into()));
    }
}

#[test]
fn nothing_gets_from_one_pr_to_the_next() {
    let code = "pr => {
        const before = [globalThis.seen, [].left, Object.prototype.mark, JSON.stringify === Math.max, typeof kept];
        globalThis.seen = (globalThis.seen ?? 0) + 1;
        Array.prototype.left = pr.title;
        Object.defineProperty(Object.prototype, 'mark', { value: pr.title });
        (0, eval)('var kept = 1');
        const said = [{ list: [...before.map(String), String(globalThis.seen)] }];
        Array.prototype.map = () => ['changed'];
        return said;
    }";
    let mut plugin = Runner::new(code, as_child);
    let first = plugin.run(&json!({ "title": "one" }));
    let clean = [
        "undefined",
        "undefined",
        "undefined",
        "false",
        "undefined",
        "1",
    ];
    let list = clean.map(String::from).into();
    assert_eq!(
        first.as_ref().unwrap().panel,
        [plain(Shows::List { list, more: 0 })]
    );
    for title in ["two", "three"] {
        assert_eq!(plugin.run(&json!({ "title": title })), first);
    }
}

#[test]
fn what_a_limit_stopped_is_not_final() {
    for why in [
        TOO_LONG,
        TOO_BIG,
        NO_ANSWER,
        NO_WALL,
        "Sift could not start the plugin: busy",
    ] {
        assert!(!is_final::<()>(&Err(why.into())), "{why}");
    }
    assert!(is_final::<()>(&Err("Line 1: nope is not defined".into())));
    assert!(is_final(&Ok(())));
    assert_eq!(wrong("() => new ArrayBuffer(1e8)"), TOO_BIG);
}
