#[cfg(not(target_os = "macos"))]
#[test]
fn the_wall_is_only_tried_on_a_mac() {
    eprintln!("not run here: the wall around plugins, because only macOS has it");
}

#[cfg(target_os = "macos")]
mod on_a_mac {
    use super::super::mac;
    use std::{
        env,
        ffi::{CStr, c_char, c_int, c_void},
        fs, io,
        net::{TcpListener, TcpStream},
        os::unix::process::CommandExt,
        process::{self, Command, Stdio},
        ptr::null_mut,
    };

    const TRY: &str = "SIFT_TEST_TRY";
    const BEHIND: &str = "SIFT_TEST_BEHIND";
    const WITH: &str = "SIFT_TEST_WITH";
    const LEFT_OPEN: i32 = 9;
    const DONE: &str = "tried: done";

    /// What macOS says when it refuses, from `sys/errno.h` and `bootstrap.h`.
    const EPERM: i32 = 1;
    const ENOENT: i32 = 2;
    const EBADF: i32 = 9;
    const ENOMEM: i32 = 12;
    const EMFILE: i32 = 24;
    const EAGAIN: i32 = 35;
    const BOOTSTRAP_NOT_PRIVILEGED: i32 = 1100;

    unsafe extern "C" {
        static bootstrap_port: u32;
        fn bootstrap_look_up(from: u32, name: *const c_char, port: *mut u32) -> c_int;
        fn fork() -> c_int;
        fn _exit(code: c_int) -> !;
        fn mmap(
            at: *mut c_void,
            size: usize,
            may: c_int,
            how: c_int,
            file: c_int,
            from: i64,
        ) -> *mut c_void;
    }

    /// Every service of macOS is found like this, before anything can be sent to it.
    fn service(name: &CStr) -> Result<(), i32> {
        let mut port = 0;
        match unsafe { bootstrap_look_up(bootstrap_port, name.as_ptr(), &raw mut port) } {
            0 => Ok(()),
            no => Err(no),
        }
    }

    fn gigabyte() -> Result<(), i32> {
        const READ_AND_WRITE: c_int = 3;
        const PRIVATE_WITHOUT_A_FILE: c_int = 0x1002;
        let got = unsafe {
            mmap(
                null_mut(),
                1 << 30,
                READ_AND_WRITE,
                PRIVATE_WITHOUT_A_FILE,
                -1,
                0,
            )
        };
        // A failure is all ones.
        if got as isize == -1 {
            Err(why(&io::Error::last_os_error()))
        } else {
            Ok(())
        }
    }

    fn split() -> Result<(), i32> {
        match unsafe { fork() } {
            -1 => Err(why(&io::Error::last_os_error())),
            0 => unsafe { _exit(0) },
            _ => Ok(()),
        }
    }

    fn why(e: &io::Error) -> i32 {
        e.raw_os_error().unwrap_or(-1)
    }

    fn attempt(what: &str, with: &str) -> Result<(), i32> {
        let done = match what {
            "read a file" => fs::read(with).map(drop),
            "list a folder" => fs::read_dir(with).map(drop),
            "write a file" => fs::write(with, "x"),
            "open a connection" => TcpStream::connect(with).map(drop),
            "wait for a connection" => TcpListener::bind(with).map(drop),
            "start a program" => Command::new(with).status().map(drop),
            "become a program" => Err(Command::new(with).arg(DONE).exec()),
            "fork" => return split(),
            "find a service" => return service(c"com.apple.system.notification_center"),
            "take a gigabyte" => return gigabyte(),
            other => panic!("{other}"),
        };
        done.map_err(|e| why(&e))
    }

    /// Not a test of its own: `tries` starts it as the process that tries something it may not do.
    #[test]
    fn the_one_who_tries() {
        let Ok(what) = env::var(TRY) else { return };
        let with = env::var(WITH).unwrap();
        // One at a time, because each must hold without the other.
        let stands = match env::var(BEHIND).unwrap().as_str() {
            "sandbox" => mac::sandbox(),
            "limits" => mac::limits(),
            "closed" => mac::close_the_rest(),
            _ => true,
        };
        assert!(stands);
        match attempt(&what, &with) {
            Ok(()) => println!("\n{DONE}"),
            Err(why) => println!("\ntried: refused {why}"),
        }
    }

    fn tries(what: &str, with: &str, behind: &str) -> String {
        // The shell leaves a file open for whatever it starts.
        let out = Command::new("/bin/sh")
            .args([
                "-c",
                &format!("exec {LEFT_OPEN}</etc/hosts; exec \"$0\" \"$@\""),
            ])
            .arg(env::current_exe().unwrap())
            .args([
                "--exact",
                "plugins::wall::tests::on_a_mac::the_one_who_tries",
                "--nocapture",
            ])
            .envs([(TRY, what), (WITH, with), (BEHIND, behind)])
            .stderr(Stdio::null())
            .output()
            .unwrap();
        let said = String::from_utf8_lossy(&out.stdout);
        let line = said.lines().find_map(|l| l.strip_prefix("tried: "));
        line.unwrap_or("nothing").into()
    }

    /// Without the wall each of these works, or a refusal would prove nothing.
    fn refused(what: &str, with: &str, behind: &str, why: &[i32]) {
        assert_eq!(
            tries(what, with, "nothing"),
            "done",
            "{what}, without a wall"
        );
        let said = tries(what, with, behind);
        assert!(
            why.iter().any(|w| said == format!("refused {w}")),
            "{what}, behind {behind}: {said}"
        );
    }

    #[test]
    fn behind_the_wall_there_is_nothing() {
        let file = env::temp_dir().join(format!("sift-wall-{}", process::id()));
        fs::write(&file, "x").unwrap();
        let written = format!("/tmp/sift-wall-{}", process::id());
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        for (what, with) in [
            ("read a file", file.to_str().unwrap()),
            ("list a folder", &env::var("HOME").unwrap()),
            ("write a file", &written),
            (
                "open a connection",
                &server.local_addr().unwrap().to_string(),
            ),
            ("wait for a connection", "127.0.0.1:0"),
            ("fork", ""),
        ] {
            refused(what, with, "sandbox", &[EPERM]);
        }
        // macOS 15 says that a program is not there, when it may not be seen.
        for (what, with) in [
            ("start a program", "/usr/bin/true"),
            ("become a program", "/bin/echo"),
        ] {
            refused(what, with, "sandbox", &[EPERM, ENOENT]);
        }
        refused("find a service", "", "sandbox", &[BOOTSTRAP_NOT_PRIVILEGED]);
        fs::remove_file(file).unwrap();
        fs::remove_file(written).unwrap();
    }

    #[test]
    fn the_limits_hold_without_the_sandbox() {
        refused("read a file", "/etc/hosts", "limits", &[EMFILE]);
        refused("fork", "", "limits", &[EAGAIN]);
        refused("take a gigabyte", "", "limits", &[ENOMEM]);
    }

    #[test]
    fn what_sift_left_open_is_closed() {
        refused(
            "read a file",
            &format!("/dev/fd/{LEFT_OPEN}"),
            "closed",
            &[EBADF],
        );
    }
}
