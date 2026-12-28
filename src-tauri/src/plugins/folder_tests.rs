use super::*;

/// A folder that is gone again after the test.
struct Folder(PathBuf);
impl Folder {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("sift-plugins-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }
    fn write(&self, file: &str, text: &str) {
        fs::write(self.0.join(file), text).unwrap();
    }
    fn read(&self, file: &str) -> String {
        fs::read_to_string(self.0.join(file)).unwrap()
    }
    /// The only plugin there is.
    fn one(&self) -> (String, String, State) {
        let mut found = all(&self.0).unwrap();
        assert_eq!(found.len(), 1);
        let Found {
            source,
            code,
            state,
            problem,
            ..
        } = found.remove(0);
        assert_eq!(problem, None);
        (source, code, state)
    }
}
impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn said(source: &str, code: &str, state: State) -> (String, String, State) {
    (source.into(), code.into(), state)
}

const TS: &str = "(pr: PluginPr) => []";
const JS: &str = "(pr          ) => []";

#[test]
fn a_folder_of_files_is_a_list_of_plugins() {
    let dir = Folder::new("list");
    fs::create_dir_all(dir.0.join("old.js")).unwrap();
    save(&dir.0, "Missing tests", TS, JS, None).unwrap();
    dir.write("clock.js", "pr => 1");
    dir.write("notes.txt", "no");
    dir.write("plugin.d.ts", "type A = 1");
    dir.write("big.js", &"x".repeat(MOST + 1));
    dir.write("a.b.js", "x");
    dir.write("half.ts.next", "x");
    let found = all(&dir.0).unwrap();
    let seen: Vec<_> = (found.iter())
        .map(|p| (&*p.name, &*p.code, p.state, p.problem.is_some()))
        .collect();
    assert_eq!(
        seen,
        [
            ("a.b", "", State::Unchecked, true),
            ("big", "", State::Unchecked, true),
            ("clock", "pr => 1", State::Unchecked, false),
            ("Missing tests", JS, State::Checked, false),
        ]
    );
}

#[test]
fn a_new_one_never_replaces_another_and_a_changed_file_is_never_written_over() {
    let dir = Folder::new("over");
    save(&dir.0, "One", TS, JS, None).unwrap();
    assert!(save(&dir.0, "One", "x", "x", None).is_err());
    save(&dir.0, "One", "() => []", "() => []", Some(TS)).unwrap();
    assert!(save(&dir.0, "One", "x", "x", Some(TS)).is_err());
    assert!(save(&dir.0, "Gone", "x", "x", Some(TS)).is_err());
    assert_eq!(dir.one(), said("() => []", "() => []", State::Checked));
    // Also not one from before there were types.
    dir.write("old.js", "pr => 1");
    assert!(save(&dir.0, "old", TS, JS, None).is_err());
    assert_eq!(dir.read("old.js"), "pr => 1");
}

#[test]
fn one_from_before_runs_as_it_is_until_it_is_changed_here() {
    let dir = Folder::new("before");
    dir.write("old.js", "pr => 1;\n");
    assert_eq!(
        dir.one(),
        said("pr => 1;\n", "pr => 1;\n", State::Unchecked)
    );
    save(&dir.0, "old", TS, JS, Some("pr => 1;\n")).unwrap();
    assert_eq!(dir.one(), said(TS, JS, State::Checked));
    assert!(dir.read("old.js").starts_with(JS));
}

#[test]
fn after_a_change_in_another_app_the_last_good_one_still_runs() {
    let dir = Folder::new("elsewhere");
    save(&dir.0, "One", TS, JS, None).unwrap();
    dir.write("One.ts", "() => nope");
    assert_eq!(dir.one(), said("() => nope", JS, State::Elsewhere));
    save(&dir.0, "One", TS, JS, Some("() => nope")).unwrap();
    assert_eq!(dir.one(), said(TS, JS, State::Checked));
    // The JavaScript itself, which always could be changed there.
    let made = dir.read("One.js");
    dir.write("One.js", &made.replace("[]", "[1]"));
    assert_eq!(dir.one().2, State::Elsewhere);
    dir.write("One.js", "pr => 2");
    assert_eq!(dir.one(), said(TS, "pr => 2", State::Elsewhere));
    // A source alone has nothing that could run yet.
    fs::remove_file(dir.0.join("One.js")).unwrap();
    assert_eq!(dir.one(), said(TS, "", State::Elsewhere));
}

#[test]
fn removing_takes_both_files() {
    let dir = Folder::new("remove");
    save(&dir.0, "One", TS, JS, None).unwrap();
    remove(&dir.0, "One").unwrap();
    assert!(fs::read_dir(&dir.0).unwrap().next().is_none());
    assert!(remove(&dir.0, "One").is_err());
    dir.write("old.js", "pr => 1");
    remove(&dir.0, "old").unwrap();
    assert!(all(&dir.0).unwrap().is_empty());
}

#[test]
fn a_name_stays_inside_the_folder() {
    let dir = Path::new("/plugins");
    assert_eq!(
        files(dir, "Clock watch-2").unwrap(),
        (dir.join("Clock watch-2.ts"), dir.join("Clock watch-2.js"))
    );
    for bad in ["", " a", "../a", "a/b", "a\\b", ".a", "a.b", "a\nb", "a\0"] {
        assert!(files(dir, bad).is_err(), "{bad:?}");
    }
    assert!(files(dir, &"a".repeat(41)).is_err());
}

#[test]
fn one_you_removed_comes_back_as_it_was() {
    let dir = Folder::new("back");
    let again = |there: (String, String, State)| {
        remove(&dir.0, "One").unwrap();
        let (source, code, state) = &there;
        bring_back(&dir.0, "One", source, code, *state).unwrap();
        assert_eq!(dir.one(), there);
        assert!(bring_back(&dir.0, "One", source, code, *state).is_err());
    };
    save(&dir.0, "One", TS, JS, None).unwrap();
    again(said(TS, JS, State::Checked));
    dir.write("One.ts", "() => [1]");
    again(said("() => [1]", JS, State::Elsewhere));
    fs::remove_file(dir.0.join("One.js")).unwrap();
    again(said("() => [1]", "", State::Elsewhere));
    remove(&dir.0, "One").unwrap();
    dir.write("One.js", "pr => 1;\n");
    again(said("pr => 1;\n", "pr => 1;\n", State::Unchecked));
}
