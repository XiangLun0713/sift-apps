//! The wall that macOS itself keeps around a plugin. Should the engine ever have a hole, the process it runs in still
//! has no files, no network, no other programs and nobody to talk to. It can only use the pipes it was started with.
//!
//! `sandbox_init` has been marked as old since macOS 10.8, but macOS offers nothing else that a process can put around
//! itself, and Chromium uses it too. Its rules are not documented, so there are as few as can be: no to everything.
//! The sets of rules that macOS has ready by name are quicker, but macOS 27 kills a process that asks for one.
//! If a new macOS ever refuses it, plugins stop running and say so.

/// Puts the wall up for as long as this process lives. False means that it does not stand, so nothing may run.
#[cfg(target_os = "macos")]
pub fn up() -> bool {
    mac::know_the_time_zone();
    mac::close_the_rest() && mac::sandbox() && mac::limits()
}

/// Only a Mac has the wall. The tests of the engine itself still run elsewhere.
#[cfg(not(target_os = "macos"))]
pub fn up() -> bool {
    cfg!(test)
}

#[cfg(target_os = "macos")]
mod mac {
    use std::{
        ffi::{CStr, c_char, c_int},
        fs,
        ptr::null_mut,
    };

    const RULES: &CStr = c"(version 1)(deny default)";

    /// In seconds, for all the PRs of one round. It also ends a plugin that hangs after Sift itself was killed.
    const PROCESSOR: u64 = 30;
    /// On top of what the process has when it starts. The engine's own limit is far below this.
    const MEMORY: u64 = 512 << 20;

    /// From `sys/resource.h`.
    const RLIMIT_CPU: c_int = 0;
    const RLIMIT_AS: c_int = 5;
    const RLIMIT_NPROC: c_int = 7;
    const RLIMIT_NOFILE: c_int = 8;

    /// The soft limit and the hard one, which can never be raised again.
    #[repr(C)]
    struct Limit(u64, u64);

    unsafe extern "C" {
        fn sandbox_init(rules: *const c_char, flags: u64, error: *mut *mut c_char) -> c_int;
        fn setrlimit(what: c_int, to: *const Limit) -> c_int;
        fn getrlimit(what: c_int, now: *mut Limit) -> c_int;
        fn tzset();
        fn close(file: c_int) -> c_int;
    }

    /// The time zone comes from a file, and without it every date in a plugin would be in UTC.
    pub fn know_the_time_zone() {
        unsafe { tzset() }
    }

    /// What Sift had open can come along by accident, and the wall does not stop the use of what is open already.
    pub fn close_the_rest() -> bool {
        let Ok(open) = fs::read_dir("/dev/fd") else {
            return false;
        };
        let open: Vec<c_int> = open
            .filter_map(|f| f.ok()?.file_name().to_str()?.parse().ok())
            .collect();
        for file in open.into_iter().filter(|f| *f > 2) {
            // The list itself is among them and closed by now, so an error says nothing.
            unsafe { close(file) };
        }
        true
    }

    pub fn sandbox() -> bool {
        // The text of an error is not freed, because the process ends then.
        let mut error = null_mut();
        unsafe { sandbox_init(RULES.as_ptr(), 0, &raw mut error) == 0 }
    }

    fn limit(what: c_int, soft: u64, hard: u64) -> bool {
        unsafe { setrlimit(what, &Limit(soft, hard)) == 0 }
    }

    /// A second fence, kept by another part of macOS. A file or a pipe that is open already is not counted.
    pub fn limits() -> bool {
        limit(RLIMIT_CPU, PROCESSOR, PROCESSOR)
            && limit(RLIMIT_NOFILE, 0, 0)
            && limit(RLIMIT_NPROC, 0, 0)
            && memory()
    }

    /// macOS refuses a limit below what the process has already, which is hundreds of gigabytes of shared system code.
    /// So this looks for the lowest one that it takes, and adds to that.
    fn memory() -> bool {
        let mut now = Limit(0, 0);
        if unsafe { getrlimit(RLIMIT_AS, &raw mut now) } != 0 {
            return false;
        }
        let (mut refused, mut taken) = (0, 1 << 47);
        while taken - refused > 1 << 20 {
            let half = refused + (taken - refused) / 2;
            if limit(RLIMIT_AS, half, now.1) {
                taken = half;
            } else {
                refused = half;
            }
        }
        limit(RLIMIT_AS, taken + MEMORY, taken + MEMORY)
    }
}

#[cfg(test)]
#[path = "wall_tests.rs"]
mod tests;
