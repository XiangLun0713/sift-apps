use super::*;
use std::{cell::Cell, os::unix::fs::PermissionsExt};

fn v(text: &str) -> Version {
    Version::parse(text).unwrap()
}

/// A folder of its own for each test, which goes with it.
struct Dir(PathBuf);
impl Dir {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("sift-update-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }
    /// A made-up Sift of this version.
    fn app(&self, version: &str) -> PathBuf {
        let app = self.0.join("Sift.app");
        let _ = fs::remove_dir_all(&app);
        fs::create_dir_all(app.join("Contents/MacOS")).unwrap();
        let plist = format!(
            "<dict><key>CFBundleShortVersionString</key>\n<string>{version}</string><key>X</key><string>y</string></dict>"
        );
        fs::write(app.join("Contents/Info.plist"), plist).unwrap();
        let program = app.join("Contents/MacOS/sift");
        fs::write(&program, version).unwrap();
        fs::set_permissions(&program, fs::Permissions::from_mode(0o755)).unwrap();
        app
    }
    fn kept(&self) -> PathBuf {
        self.0.join("before")
    }
}
impl Drop for Dir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn the_version_before_comes_back_as_it_was() {
    if cfg!(target_os = "macos") {
        // These made-up apps have no signature to look at.
        return;
    }
    let dir = Dir::new("back");
    let app = dir.app("1.2.0");
    keep(&app, &dir.kept(), &v("1.2.0")).unwrap();
    dir.app("1.3.0");
    let (version, file) = before(&dir.kept(), &v("1.3.0")).unwrap();
    assert_eq!(version, v("1.2.0"));
    put_back(&file, &app, &version).unwrap();
    assert_eq!(version_of(&app), Some(v("1.2.0")));
    let program = fs::metadata(app.join("Contents/MacOS/sift")).unwrap();
    assert_eq!(program.permissions().mode() & 0o777, 0o755);
    // Now it is the one that runs, so there is nothing before it, and nothing is left lying about.
    assert_eq!(before(&dir.kept(), &v("1.2.0")), None);
    assert_eq!(fs::read_dir(&dir.0).unwrap().count(), 2);
}

#[test]
fn what_cannot_be_put_back_leaves_the_app_alone() {
    let dir = Dir::new("alone");
    let app = dir.app("1.2.0");
    keep(&app, &dir.kept(), &v("1.2.0")).unwrap();
    let app = dir.app("1.3.0");
    let (_, file) = before(&dir.kept(), &v("1.3.0")).unwrap();
    // It says another version than its name, and then it is no archive at all.
    assert!(put_back(&file, &app, &v("1.1.0")).is_err());
    fs::write(&file, "half of it").unwrap();
    assert!(put_back(&file, &app, &v("1.2.0")).is_err());
    assert_eq!(version_of(&app), Some(v("1.3.0")));
    assert_eq!(fs::read_dir(&dir.0).unwrap().count(), 2);
}

#[test]
fn one_way_back_is_kept_and_never_a_newer_one() {
    let dir = Dir::new("tidy");
    for version in ["1.1.0", "1.2.0", "1.3.0-beta.1", "1.3.0"] {
        keep(&dir.app(version), &dir.kept(), &v(version)).unwrap();
    }
    fs::write(dir.kept().join("notes.txt"), "").unwrap();
    tidy(&dir.kept(), &v("1.3.0"));
    let left: Vec<Version> = kept(&dir.kept()).into_iter().map(|(v, _)| v).collect();
    assert_eq!(left, [v("1.3.0-beta.1")]);
}

const GOOD: &[u8] = b"signed";
fn signed(bytes: &[u8]) -> Result<(), String> {
    (bytes == GOOD)
        .then_some(())
        .ok_or_else(|| "the signature does not fit".into())
}
fn load(file: &Path, gives: &[u8]) -> (Result<(), String>, u32) {
    let asked = Cell::new(0);
    let done = tauri::async_runtime::block_on(whole(file, signed, || {
        asked.set(asked.get() + 1);
        async { Ok(gives.to_vec()) }
    }));
    (done, asked.get())
}

#[test]
fn a_broken_signature_leaves_nothing_on_the_disk() {
    let dir = Dir::new("signature");
    let file = dir.0.join("next/loaded.tar.gz");
    assert!(load(&file, b"changed").0.is_err());
    assert!(!file.exists());
}

#[test]
fn half_a_version_is_loaded_again_and_a_whole_one_is_not() {
    let dir = Dir::new("half");
    let file = dir.0.join("loaded.tar.gz");
    fs::write(&file, &GOOD[..3]).unwrap();
    assert_eq!(load(&file, GOOD), (Ok(()), 1));
    assert_eq!(fs::read(&file).unwrap(), GOOD);
    assert_eq!(load(&file, b"never asked for"), (Ok(()), 0));
}

#[test]
fn a_place_that_cannot_be_written_is_named() {
    let dir = Dir::new("place");
    let app = dir.app("1.2.0");
    let program = app.join("Contents/MacOS/sift");
    assert_eq!(bundle(&program).as_deref(), Some(app.as_path()));
    assert_eq!(place(Some(&app)), Place::Free);
    assert_eq!(
        place(bundle(Path::new("/x/target/debug/sift")).as_deref()),
        Place::Loose
    );
    let first_look = Path::new("/private/var/folders/x/AppTranslocation/1/d/Sift.app");
    assert_eq!(place(Some(first_look)), Place::Sealed);
    fs::set_permissions(&dir.0, fs::Permissions::from_mode(0o555)).unwrap();
    // Root may write everywhere, and some machines run the tests as root.
    if may_write(&dir.0).is_err() {
        assert_eq!(place(Some(&app)), Place::Locked);
    }
    fs::set_permissions(&dir.0, fs::Permissions::from_mode(0o755)).unwrap();
}
