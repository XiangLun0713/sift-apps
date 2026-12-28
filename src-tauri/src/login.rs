//! Starting Sift when you log in: a small file that macOS reads then. It is there or it is not, and that is the setting.

use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
};

/// How Sift knows that macOS started it, so no window opens.
pub const FLAG: &str = "--at-login";

/// The name and label that Sift has always used. With another one, an older file would stay and start Sift twice, and
/// an older Sift would not find the setting. `scripts/install.ts` knows it too.
fn file(home: &Path) -> PathBuf {
    home.join("Library/LaunchAgents/Sift.plist")
}

pub fn is_on(home: &Path) -> bool {
    file(home).exists()
}

pub fn set(home: &Path, on: bool) -> Result<(), String> {
    let file = file(home);
    let done = if on {
        let app = std::env::current_exe().and_then(|app| app.canonicalize());
        app.and_then(|app| {
            fs::create_dir_all(home.join("Library/LaunchAgents"))?;
            fs::write(&file, text(&app.to_string_lossy()))
        })
    } else {
        match fs::remove_file(&file) {
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
            done => done,
        }
    };
    done.map_err(|e| e.to_string())
}

fn text(app: &str) -> String {
    let app = app
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>Sift</string>
  <key>ProgramArguments</key>
  <array>
    <string>{app}</string>
    <string>{FLAG}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
"#
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What Sift 1.1 wrote, with a path that is no longer right.
    const OLD: &str = "<plist version=\"1.0\"><dict><key>Label</key><string>Sift</string><key>AssociatedBundleIdentifiers</key><array></array><key>ProgramArguments</key><array><string>/old/Sift.app/Contents/MacOS/sift</string><string>--at-login</string></array><key>RunAtLoad</key><true/></dict></plist>";

    fn home(name: &str) -> PathBuf {
        let home = std::env::temp_dir().join(format!("sift-login-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        fs::create_dir_all(&home).unwrap();
        home
    }

    #[test]
    fn turns_on_and_off_and_off_again() {
        let home = home("switch");
        assert!(!is_on(&home));
        set(&home, true).unwrap();
        assert!(is_on(&home));
        let me = std::env::current_exe().unwrap().canonicalize().unwrap();
        let written = fs::read_to_string(file(&home)).unwrap();
        assert!(written.contains(&format!("<string>{}</string>", me.display())));
        set(&home, false).unwrap();
        assert!(!is_on(&home));
        set(&home, false).unwrap();
        fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn keeps_the_setting_of_an_older_sift_and_never_starts_twice() {
        let home = home("older");
        let folder = home.join("Library/LaunchAgents");
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join("Sift.plist"), OLD).unwrap();
        fs::write(folder.join("Other.plist"), "not ours").unwrap();
        assert!(is_on(&home));

        set(&home, true).unwrap();
        assert_eq!(fs::read_dir(&folder).unwrap().count(), 2);
        let now = fs::read_to_string(folder.join("Sift.plist")).unwrap();
        assert!(!now.contains("/old/"), "{now}");

        set(&home, false).unwrap();
        assert!(!is_on(&home));
        assert!(folder.join("Other.plist").exists());
        fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn a_folder_name_cannot_add_to_the_file() {
        let text = text("/Apps/A&B</string><string>x/sift");
        assert!(text.contains("<string>/Apps/A&amp;B&lt;/string&gt;&lt;string&gt;x/sift</string>"));
    }
}
