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
        let small: serde_json::Value = serde_json::from_str(r#"{"title":"x","files":[{"path":"a.ts","added":["const n = 1;"],"removed":[]}]}"#).unwrap();
        for prs in [1, 80] {
            let mut took = [vec![], vec![]];
            for i in 0..200 {
                for which in [i % 2, 1 - i % 2] {
                    let t = std::time::Instant::now();
                    let mut r = plugins::engine::Runner::new("pr => [{ big: pr.files.length }]", || { let mut c = std::process::Command::new(["./without", "./with"][which]); c.current_dir("/"); c = std::process::Command::new(std::fs::canonicalize(["./without", "./with"][which]).unwrap()); c.arg("--run-plugin"); Ok(c) });
                    for _ in 0..prs { r.run(&small).unwrap(); }
                    took[which].push(t.elapsed().as_micros());
                }
            }
            for t in &mut took { t.sort(); }
            println!("BENCH {prs} PRs: without median {} p25 {}, with median {} p25 {} us", took[0][100], took[0][50], took[1][100], took[1][50]);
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
