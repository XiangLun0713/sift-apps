use super::*;

/// A made-up home. Nothing in it is anyone's code.
struct Home(PathBuf);
impl Drop for Home {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

impl Home {
    fn new(name: &str) -> Self {
        let root = std::env::temp_dir().join(format!("sift-places-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        Self(root)
    }
    fn copy(&self, at: &str, slug: &str) -> PathBuf {
        let dir = self.0.join(at);
        fs::create_dir_all(&dir).unwrap();
        git(&dir, &["init", "-q", "-b", "main"]).unwrap();
        let url = format!("git@github.com:{slug}.git");
        git(&dir, &["remote", "add", "origin", &url]).unwrap();
        dir
    }
    fn places(&self, folders: &[&str], copies: &[(&str, &str)]) -> Places {
        let config = Config {
            code: folders.first().copied().unwrap_or_default().into(),
            folders: folders.iter().skip(1).map(|f| f.to_string()).collect(),
            copies: (copies.iter())
                .map(|(repo, dir)| (repo.to_string(), dir.to_string()))
                .collect(),
            ..Config::default()
        };
        Places::of(&config, &self.0)
    }
}

fn pr(owner: &str, repo: &str) -> PrRef {
    PrRef {
        owner: owner.into(),
        repo: repo.into(),
        number: 1,
    }
}

/// Knows that nothing was renamed, so no test asks GitHub.
fn store() -> Store {
    let store = Store::memory();
    for (repo, now) in [("web", "web"), ("app", "app"), ("old", "new")] {
        for owner in ["acme", "globex"] {
            store.put(&format!("renamed:{owner}/{repo}"), now).unwrap();
        }
    }
    store
}

#[test]
fn knows_every_form_of_an_address() {
    for url in [
        "git@github.com:acme/web.git\n",
        "https://github.com/acme/web",
        "https://github.com/acme/web.git",
        "ssh://git@github.com/acme/web.git",
    ] {
        assert_eq!(slug(url), Some(("acme".into(), "web".into())), "{url}");
    }
    assert_eq!(slug("https://example.com/acme/web"), None);
}

#[test]
fn reads_only_the_address_of_origin() {
    let text = "[remote \"fork\"]\n\turl = a\n[remote \"origin\"]\n\tfetch = x\n\turl = b\n[branch \"main\"]\n\turl = c\n";
    assert_eq!(origin(text), Some("b"));
    assert_eq!(origin("[core]\n\turl = a\n"), None);
}

#[test]
fn finds_projects_in_several_folders_and_some_levels_down() {
    let home = Home::new("several");
    let web = home.copy("code/globex/apps/web", "globex/web");
    let app = home.copy("work/app", "acme/app");
    let places = home.places(&["~/code", "~/work"], &[]);
    let at = |owner, repo| places.checkout(&store(), &pr(owner, repo));
    assert_eq!(at("globex", "WEB"), Ok(web));
    assert_eq!(at("acme", "app"), Ok(app.clone()));
    // The same name at another owner is another repository.
    assert!(at("acme", "web").unwrap_err().contains("no copy of web"));
    // The folder can be the project itself.
    let alone = home.places(&["~/work/app"], &[]);
    assert_eq!(alone.checkout(&store(), &pr("acme", "app")), Ok(app));
    assert_eq!(
        home.places(&[], &[]).checkout(&store(), &pr("acme", "app")),
        Err(NONE.into())
    );
}

#[test]
fn a_folder_that_is_gone_takes_nothing_from_the_others() {
    let home = Home::new("gone");
    let app = home.copy("work/app", "acme/app");
    let places = home.places(&["/nothing/is/here", "~/work"], &[]);
    assert_eq!(places.checkout(&store(), &pr("acme", "app")), Ok(app));
    let looked = look(&places, &store(), |_, _| true);
    assert_eq!(looked.folders, [None, Some(1)]);
}

#[test]
fn what_macos_asks_about_and_what_is_inside_a_copy_is_left_alone() {
    let home = Home::new("left");
    home.copy("Documents/app", "acme/app");
    home.copy(".cache/app", "acme/app");
    let web = home.copy("web", "acme/web");
    home.copy("web/vendor/app", "acme/app");
    let dirs = |p: Places| -> Vec<PathBuf> { p.all().into_iter().map(|c| c.dir).collect() };
    assert_eq!(dirs(home.places(&["~"], &[])), [web]);
    // You named it, so macOS may ask.
    assert_eq!(dirs(home.places(&["~/Documents"], &[])).len(), 1);
}

#[test]
fn with_two_copies_only_you_say_which() {
    let home = Home::new("two");
    let first = home.copy("code/web", "acme/web");
    home.copy("old/web", "acme/web");
    home.copy("code/app", "acme/app");
    let web = pr("acme", "web");
    let folders = ["~/code", "~/old", "~/code/web"];
    let two = home.places(&folders, &[]);
    let said = two.checkout(&store(), &web).unwrap_err();
    // The first one is in two of your folders, and is still one.
    assert_eq!(said, "You have 2 copies of web. Choose one");
    // To read what was committed, either is right.
    assert_eq!(two.any(&store(), &web), Some(first));

    let chosen = home.places(&folders, &[("Acme/Web", "~/old/web")]);
    let old = home.0.join("old/web");
    assert_eq!(chosen.checkout(&store(), &web), Ok(old));

    // A shell must never start in the code of another repository.
    for bad in ["~/code/app", "~/code", "/nothing/is/here"] {
        let wrong = home.places(&folders, &[("acme/web", bad)]);
        let said = wrong.checkout(&store(), &web).unwrap_err();
        assert!(said.ends_with("is not a copy of web"), "{said}");
        assert_eq!(wrong.any(&store(), &web), None);
        assert_eq!(look(&wrong, &store(), |_, _| true).wrong, ["acme/web"]);
    }
}

#[test]
fn a_copy_with_the_old_name_still_counts() {
    let home = Home::new("renamed");
    let old = home.copy("code/old", "acme/old");
    let places = home.places(&["~/code"], &[]);
    assert_eq!(places.checkout(&store(), &pr("acme", "new")), Ok(old));
}

#[test]
fn a_copy_of_a_repository_you_did_not_allow_is_not_named() {
    let home = Home::new("allowed");
    home.copy("code/web", "Acme/web");
    home.copy("code/secret", "globex/secret");
    let copies = [("globex/secret", "/nothing"), ("acme/web", "~/code/web")];
    let places = home.places(&["~/code"], &copies);
    let looked = look(&places, &store(), |owner, _| {
        owner.eq_ignore_ascii_case("acme")
    });
    assert_eq!(looked.folders, [Some(1)]);
    let web = ("acme/web".to_string(), vec!["~/code/web".to_string()]);
    assert_eq!(looked.repos, BTreeMap::from([web]));
    assert!(looked.wrong.is_empty());
}

#[test]
fn a_folder_is_written_as_people_do() {
    let home = Path::new("/home/robin");
    for (folder, text) in [
        ("/home/robin/code/web", "~/code/web"),
        ("/home/robin", "~"),
        ("/home/robinson/web", "/home/robinson/web"),
        ("/srv/web", "/srv/web"),
    ] {
        assert_eq!(short(Path::new(folder), Some(home)), text);
    }
    assert_eq!(short(Path::new("/srv/web"), None), "/srv/web");
}
