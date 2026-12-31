use super::*;
use std::{fs, os::unix::fs::PermissionsExt, path::PathBuf};

const GONE: &str = "1234567890123456789012345678901234567890";

/// A made-up repository whose settings name a program at every place where git would start one.
struct Trap(PathBuf);
impl Drop for Trap {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
impl Trap {
    fn new(name: &str) -> Self {
        let root = std::env::temp_dir().join(format!("sift-git-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("web")).unwrap();
        let trap = Self(root);
        let program = trap.0.join("program");
        let mark = trap.mark();
        fs::write(
            &program,
            format!("#!/bin/sh\necho ran >> '{}'\nexit 1\n", mark.display()),
        )
        .unwrap();
        fs::set_permissions(&program, fs::Permissions::from_mode(0o755)).unwrap();
        trap.plain(&["init", "-q", "-b", "main"]);
        fs::write(trap.dir().join("a"), "send\n").unwrap();
        trap.plain(&["add", "a"]);
        let who = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
        let commit = ["-c", "commit.gpgsign=false", "commit", "-qm", "x"];
        trap.plain(&[&who[..], &commit].concat());
        // Signed by nobody, so that git asks the program about it.
        let commit = trap.plain(&["cat-file", "commit", "HEAD"]);
        let (head, words) = commit.split_once("\n\n").unwrap();
        let sign = "gpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----";
        fs::write(trap.0.join("signed"), format!("{head}\n{sign}\n\n{words}")).unwrap();
        let file = trap.0.join("signed");
        let signed = trap.plain(&["hash-object", "-t", "commit", "-w", &file.to_string_lossy()]);
        trap.plain(&["update-ref", "refs/remotes/origin/main", signed.trim()]);
        trap.plain(&["update-ref", "HEAD", signed.trim()]);
        let program = program.display();
        for (key, value) in [
            ("core.repositoryformatversion", "1".to_string()),
            ("extensions.partialclone", "p".into()),
            ("remote.p.promisor", "true".into()),
            ("remote.p.url", format!("ext::{program} x")),
            ("protocol.ext.allow", "always".into()),
            ("core.fsmonitor", format!("{program} x")),
            ("gpg.program", program.to_string()),
            ("log.showSignature", "true".into()),
        ] {
            trap.plain(&["config", key, &value]);
        }
        let _ = fs::remove_file(trap.mark());
        trap
    }
    fn dir(&self) -> PathBuf {
        self.0.join("web")
    }
    fn mark(&self) -> PathBuf {
        self.0.join("mark")
    }
    /// Git as it is, to make the trap and to see that it works.
    fn plain(&self, args: &[&str]) -> String {
        let out = Command::new("/usr/bin/git")
            .current_dir(self.dir())
            .args(args)
            .output()
            .unwrap();
        String::from_utf8_lossy(&out.stdout).into_owned()
    }
    fn ran(&self) -> bool {
        fs::remove_file(self.mark()).is_ok()
    }
}

#[test]
fn the_settings_of_a_repository_start_nothing() {
    let trap = Trap::new("trap");
    let missing = format!("{GONE}^{{commit}}");
    for args in [
        &["cat-file", "-e", &missing][..],
        &["merge-base", "--is-ancestor", GONE, "HEAD"],
        &["show", "--no-patch", "--format=%cI", "HEAD"],
        &["log", "--format=%H %s"],
        &["status", "--porcelain"],
    ] {
        trap.plain(args);
        assert!(trap.ran(), "the trap does not work for {args:?}");
        let _ = say(&trap.dir(), args);
        assert!(!trap.ran(), "{args:?}");
    }
}

#[test]
fn reading_who_uses_a_name_starts_nothing() {
    let trap = Trap::new("uses");
    let found = crate::uses::find(
        &trap.0.join("none"),
        Some(&trap.dir()),
        GONE,
        "main",
        "send",
    );
    assert!(found.is_some());
    assert!(!trap.ran());
}

#[test]
fn a_file_that_never_ends_does_not_hold_sift_up() {
    let trap = Trap::new("pipe");
    let pipe = trap.0.join("pipe");
    let made = Command::new("mkfifo").arg(&pipe).status().unwrap();
    assert!(made.success());
    trap.plain(&["config", "include.path", &pipe.to_string_lossy()]);
    let said = within(Duration::from_millis(300), &trap.dir(), &["config", "a.b"]);
    assert!(said.unwrap_err().starts_with("Git took too long"));
}

#[test]
fn a_child_that_says_nothing_is_stopped() {
    let mut child = Command::new("/bin/sleep")
        .arg("60")
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let said = take(Duration::from_millis(100), &mut child, |mut from| {
        from.read_to_end(&mut Vec::new()).is_ok()
    });
    assert_eq!(said, None);
    assert!(child.try_wait().unwrap().is_some());
}
