use super::*;
use std::{fs, time::Instant};

struct Started {
    shell: Arc<Shell>,
    seen: Arc<Mutex<Vec<u8>>>,
    gone: mpsc::Receiver<()>,
    folder: PathBuf,
}

fn start(name: &str) -> Started {
    let folder = std::env::temp_dir().join(format!("sift-shell-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&folder);
    fs::create_dir_all(&folder).unwrap();
    // Not the shell of who runs the test, whose setup nobody knows.
    let mut command = CommandBuilder::new("/bin/sh");
    for (name, value) in login(&folder).iter_full_env_as_str() {
        command.env(name, value);
    }
    command.env_remove("ENV");
    command.env("PS1", "> ");
    command.cwd(&folder);
    let seen = Arc::new(Mutex::new(Vec::new()));
    let (all, (tell, gone)) = (seen.clone(), mpsc::channel());
    let size = Size { cols: 80, rows: 24 };
    let shell = Shell::run(
        (1, "acme/web", &folder),
        command,
        size,
        move |part| {
            all.lock().unwrap().extend(part);
            true
        },
        move || tell.send(()).unwrap_or_default(),
    );
    Started {
        shell: shell.unwrap(),
        seen,
        gone,
        folder,
    }
}

fn until(what: &str, mut is: impl FnMut() -> bool) {
    let from = Instant::now();
    while !is() {
        assert!(from.elapsed() < Duration::from_secs(10), "{what}");
        thread::sleep(Duration::from_millis(20));
    }
}

impl Started {
    fn text(&self) -> String {
        String::from_utf8_lossy(&self.seen.lock().unwrap()).into()
    }
    fn shows(&self, what: &str) {
        until(&format!("no {what} in {}", self.text()), || {
            self.shell.took(MOST);
            self.text().contains(what)
        });
    }
    fn types(&self, text: &str) {
        self.shell.write(text.into()).unwrap();
    }
}
impl Drop for Started {
    fn drop(&mut self) {
        end(std::slice::from_ref(&self.shell));
        let _ = fs::remove_dir_all(&self.folder);
    }
}

#[test]
fn it_starts_in_the_folder_with_colours_and_the_size_of_the_panel() {
    let s = start("begins");
    s.types("echo \"at $(basename \"$PWD\") $TERM $COLORTERM ${LANG:+said}\"; stty size\r");
    let folder = s.folder.file_name().unwrap().to_string_lossy();
    s.shows(&format!("at {folder} xterm-256color truecolor said"));
    s.shows("24 80");
    s.shell.resize(Size { cols: 61, rows: 9 }).unwrap();
    s.types("stty size\r");
    s.shows("9 61");
}

#[test]
fn control_c_ends_a_program_and_not_the_shell() {
    let s = start("interrupt");
    s.types("sleep 300\r");
    until("sleep runs", || s.shell.runs() == ["sleep"]);
    s.types("\u{3}");
    until("sleep ended", || s.shell.runs().is_empty());
    s.types("echo still $((1 + 1)) here\r");
    s.shows("still 2 here");
    assert!(!s.shell.has_ended());
}

#[test]
fn closing_ends_all_that_it_started_also_what_ignores_it() {
    let s = start("closes");
    s.types("nohup sleep 301 >/dev/null 2>&1 &\r");
    s.types("(trap '' HUP TERM INT; while :; do sleep 0.2; done) &\r");
    s.types("sleep 302\r");
    until("three run", || {
        let all = session(&[s.shell.pid]);
        all.iter().filter(|p| p.name == "sleep").count() >= 3
    });
    end(std::slice::from_ref(&s.shell));
    assert!(session(&[s.shell.pid]).is_empty());
    s.gone.recv_timeout(Duration::from_secs(5)).unwrap();
    assert!(s.shell.has_ended() && s.shell.runs().is_empty());
}

#[test]
fn a_shell_you_leave_takes_the_rest_along() {
    let s = start("leaves");
    s.types("nohup sleep 303 >/dev/null 2>&1 &\r");
    until("it runs", || s.shell.runs() == ["sleep"]);
    s.types("exit\r");
    s.gone.recv_timeout(Duration::from_secs(5)).unwrap();
    assert!(session(&[s.shell.pid]).is_empty());
}

#[test]
fn a_command_you_did_not_finish_never_runs() {
    let s = start("half");
    s.shows(">");
    s.types("touch ran");
    s.shows("touch ran");
    end(std::slice::from_ref(&s.shell));
    s.gone.recv_timeout(Duration::from_secs(5)).unwrap();
    assert!(!s.folder.join("ran").exists());
}

#[test]
fn a_program_waits_while_the_page_has_enough_to_draw() {
    let flow = Arc::new(Flow::default());
    flow.add(MOST + 1);
    let (other, (tell, passed)) = (flow.clone(), mpsc::channel());
    thread::spawn(move || {
        other.add(1);
        tell.send(()).unwrap();
    });
    assert!(passed.recv_timeout(Duration::from_millis(200)).is_err());
    flow.took(MOST);
    passed.recv_timeout(Duration::from_secs(2)).unwrap();
}
