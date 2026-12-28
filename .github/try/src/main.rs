#![allow(dead_code)]
mod plugins {
    #[path = "../../../../src-tauri/src/plugins/engine.rs"]
    pub mod engine;
    #[path = "../../../../src-tauri/src/plugins/wall.rs"]
    pub mod wall;
    pub const EXAMPLES: [(&str, &str); 1] = [("Clock", include_str!("../../../src-tauri/plugins/clock-watch.js"))];
}
fn main() {
    if plugins::engine::ran_as_child() { return; }
    let me = std::env::args().nth(1).unwrap_or("plain".into());
    if me == "fds" { for e in std::fs::read_dir("/dev/fd").unwrap() { print!("{:?} ", e.unwrap().file_name()); } println!(); return; }
    if me == "bench" {
        let program = |which: usize| std::fs::canonicalize(["./without", "./with"][which]).unwrap();
        for (files, lines) in [(1, 1), (5, 20), (10, 40), (30, 60)] {
            let line = "  const total = items.reduce((sum, item) => sum + item.price, 0);";
            let pr = serde_json::json!({"title":"x","files":(0..files).map(|i| serde_json::json!({"path":format!("src/a{i}.ts"),"added":vec![line;lines],"removed":vec![line;lines/2]})).collect::<Vec<_>>()});
            let mut took = [vec![], vec![]];
            for i in 0..100 {
                for which in [i % 2, 1 - i % 2] {
                    let t = std::time::Instant::now();
                    let mut r = plugins::engine::Runner::new(include_str!("../../../src-tauri/plugins/missing-tests.js"), || { let mut c = std::process::Command::new(program(which)); c.arg("--run-plugin"); Ok(c) });
                    for _ in 0..80 { r.run(&pr).unwrap(); }
                    took[which].push(t.elapsed().as_micros());
                }
            }
            for t in &mut took { t.sort(); }
            println!("BENCH 80 PRs of {files} files, {lines} lines: without {} us, with {} us, {:+.1}%", took[0][50], took[1][50], 100.0 * (took[1][50] as f64 / took[0][50] as f64 - 1.0));
        }
        return;
    }
    if me == "profile" {
        use std::ffi::*;
        unsafe extern "C" { fn sandbox_init(rules: *const c_char, flags: u64, error: *mut *mut c_char) -> c_int; }
        let a = |n| std::env::args().nth(n).unwrap();
        let (rules, flags) = (CString::new(a(2)).unwrap(), a(3).parse().unwrap());
        let mut e = std::ptr::null_mut();
        let t = std::time::Instant::now();
        let r = unsafe { sandbox_init(rules.as_ptr(), flags, &mut e) };
        let t = t.elapsed();
        println!("PROFILE {} {r} {t:?} read {:?} list {:?} write {:?} tcp {:?} run {:?}", a(2), std::fs::read("/etc/hosts").map(|x| x.len()).map_err(|e| e.raw_os_error()), std::fs::read_dir(std::env::var("HOME").unwrap()).is_ok(), std::fs::write("/tmp/zz", "x").is_ok(), std::net::TcpStream::connect("1.1.1.1:53").map_err(|e| e.raw_os_error()).is_ok(), std::process::Command::new("/usr/bin/true").status().is_ok());
        return;
    }
    if me == "stages" { plugins::wall::stages(); return; }
    let mut p = serde_json::json!({"title":"x","files":[]});
    p["files"] = (0..40).map(|i| serde_json::json!({"path":format!("a{i}.ts"),"added":vec!["const a = 1;";200],"removed":[]})).collect();
    for code in ["pr => [{ text: [new Date(0).toString(), new Date(1.8e12).toString(), Math.random() > 2, pr.files.flatMap(f => f.added).length].join() }]",
      "() => { const a = []; for (;;) a.push('x'.repeat(1e6)) }", "() => { while (true) {} }", "() => { throw new Error('x'.repeat(9e6)) }", "() => { const f = () => f(); f() }",
      "() => [{ text: String(new ArrayBuffer(6e7).byteLength) }]"] {
        println!("{:?}", plugins::engine::Runner::new(code, plugins::engine::myself).run(&p));
    }
    let mut all = vec![];
    for _ in 0..25 {
        let t = std::time::Instant::now();
        let mut r = plugins::engine::Runner::new("pr => [{ big: pr.files.length }]", plugins::engine::myself);
        for _ in 0..80 { r.run(&p).unwrap(); }
        all.push(t.elapsed().as_micros());
    }
    all.sort();
    println!("80 PRs, {me}: median {} us, fastest {} us", all[12], all[0]);
}
