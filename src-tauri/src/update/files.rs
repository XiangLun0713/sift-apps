//! The files of an update: the new version that waits for you, and the one before it, which stays here as the way back.
//! That one is packed, because a second `Sift.app` on the disk could be opened by a link in place of the real one.

use semver::Version;
use std::{
    ffi::CString,
    fs,
    io::ErrorKind,
    os::unix::ffi::OsStrExt,
    path::{Path, PathBuf},
    process::Command,
};

/// Where this copy of Sift stands, and whether it can be replaced there.
#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Place {
    Free,
    /// Only an administrator may change this folder. macOS asks for the password.
    Locked,
    /// Opened from a disk image, or from where macOS put it for a first look. Nothing can be written there.
    Sealed,
    /// Not an app at all, as while Sift is built.
    Loose,
}

/// The `.app` that holds this program.
pub fn bundle(program: &Path) -> Option<PathBuf> {
    (program.ancestors())
        .find(|p| p.extension().is_some_and(|e| e == "app"))
        .map(Path::to_path_buf)
}

fn may_write(path: &Path) -> Result<(), ErrorKind> {
    let Ok(text) = CString::new(path.as_os_str().as_bytes()) else {
        return Err(ErrorKind::InvalidInput);
    };
    // SAFETY: the text ends with a zero, outlives the call, and is only read.
    match unsafe { libc::access(text.as_ptr(), libc::W_OK) } {
        0 => Ok(()),
        _ => Err(std::io::Error::last_os_error().kind()),
    }
}

pub fn place(app: Option<&Path>) -> Place {
    let Some((app, folder)) = app.and_then(|a| Some((a, a.parent()?))) else {
        return Place::Loose;
    };
    if app
        .components()
        .any(|c| c.as_os_str() == "AppTranslocation")
    {
        return Place::Sealed;
    }
    match may_write(folder).and_then(|()| may_write(app)) {
        Ok(()) => Place::Free,
        Err(ErrorKind::ReadOnlyFilesystem) => Place::Sealed,
        Err(_) => Place::Locked,
    }
}

/// Gives the new version, from the disk when it is there whole. `load` gets it from the network and `sound` looks at its
/// signature, so nothing that fails there is ever kept.
pub async fn whole<F: Future<Output = Result<Vec<u8>, String>>>(
    file: &Path,
    sound: impl Fn(&[u8]) -> Result<(), String>,
    load: impl FnOnce() -> F,
) -> Result<(), String> {
    if fs::read(file).is_ok_and(|bytes| sound(&bytes).is_ok()) {
        return Ok(());
    }
    let _ = fs::remove_file(file);
    let bytes = load().await?;
    sound(&bytes)?;
    if let Some(dir) = file.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let half = file.with_extension("half");
    fs::write(&half, bytes).map_err(|e| e.to_string())?;
    fs::rename(&half, file).map_err(|e| e.to_string())
}

fn run(program: &str, set: impl FnOnce(&mut Command) -> &mut Command) -> Result<(), String> {
    let mut command = Command::new(program);
    let done = set(&mut command).output().map_err(|e| e.to_string())?;
    if done.status.success() {
        return Ok(());
    }
    let why = String::from_utf8_lossy(&done.stderr);
    Err(format!("{program}: {}", why.trim()))
}

fn kept_as(version: &Version) -> String {
    format!("Sift-{version}.tar.gz")
}

/// Packs the app as it stands, before anything replaces it.
pub fn keep(app: &Path, dir: &Path, version: &Version) -> Result<(), String> {
    let (Some(folder), Some(name)) = (app.parent(), app.file_name()) else {
        return Err("this copy of Sift is not an app".into());
    };
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let half = dir.join("half");
    run("/usr/bin/tar", |c| {
        c.arg("-czf").arg(&half).arg("-C").arg(folder).arg(name)
    })
    .and_then(|()| fs::rename(&half, dir.join(kept_as(version))).map_err(|e| e.to_string()))
    .inspect_err(|_| drop(fs::remove_file(&half)))
}

fn kept(dir: &Path) -> Vec<(Version, PathBuf)> {
    let Ok(all) = fs::read_dir(dir) else {
        return Vec::new();
    };
    all.flatten()
        .filter_map(|e| {
            let name = e.file_name().into_string().ok()?;
            let version = name.strip_prefix("Sift-")?.strip_suffix(".tar.gz")?;
            Some((Version::parse(version).ok()?, e.path()))
        })
        .collect()
}

/// The newest version on this Mac that is older than the one that runs.
pub fn before(dir: &Path, mine: &Version) -> Option<(Version, PathBuf)> {
    (kept(dir).into_iter())
        .filter(|(v, _)| v < mine)
        .max_by(|(a, _), (b, _)| a.cmp(b))
}

/// One way back is enough. Only once the version that runs has come up, or a failed update would cost you the last one.
pub fn tidy(dir: &Path, mine: &Version) {
    let stays = before(dir, mine).map(|(_, file)| file);
    for (_, file) in kept(dir) {
        if Some(&file) != stays.as_ref() {
            let _ = fs::remove_file(file);
        }
    }
}

/// The version an app says it is.
fn version_of(app: &Path) -> Option<Version> {
    let text = fs::read_to_string(app.join("Contents/Info.plist")).ok()?;
    let (_, rest) = text.split_once("<key>CFBundleShortVersionString</key>")?;
    let (_, rest) = rest.split_once("<string>")?;
    Version::parse(rest.split_once("</string>")?.0.trim()).ok()
}

/// Whether nothing in the app was changed since it was built. Only macOS can say.
fn untouched(app: &Path) -> Result<(), String> {
    if !cfg!(target_os = "macos") {
        return Ok(());
    }
    run("/usr/bin/codesign", |c| {
        c.args(["--verify", "--deep", "--strict"]).arg(app)
    })
}

/// Puts a kept version in the place of this one. When anything fails, this one stands where it stood.
pub fn put_back(file: &Path, app: &Path, version: &Version) -> Result<(), String> {
    let folder = app.parent().ok_or("this copy of Sift is not an app")?;
    // Beside the app, because a rename only works within one disk.
    let work = folder.join(format!(".sift-back-{}", std::process::id()));
    let _ = fs::remove_dir_all(&work);
    let done = swap(file, app, version, &work);
    // What could not be put back is all that is left of the app, so it is never cleared away.
    if app.exists() {
        let _ = fs::remove_dir_all(&work);
    }
    done
}

fn swap(file: &Path, app: &Path, version: &Version, work: &Path) -> Result<(), String> {
    let (new, old) = (work.join("new"), work.join("old"));
    fs::create_dir_all(&new).map_err(|e| e.to_string())?;
    run("/usr/bin/tar", |c| {
        c.arg("-xzf").arg(file).arg("-C").arg(&new)
    })?;
    let there = (fs::read_dir(&new).map_err(|e| e.to_string())?.flatten())
        .map(|e| e.path())
        .find(|p| p.extension().is_some_and(|e| e == "app"))
        .ok_or("the kept version holds no app")?;
    if version_of(&there).as_ref() != Some(version) {
        return Err("the kept version is not the one it should be".into());
    }
    untouched(&there)?;
    fs::rename(app, &old).map_err(|e| e.to_string())?;
    fs::rename(&there, app).map_err(|e| match fs::rename(&old, app) {
        Ok(()) => e.to_string(),
        Err(_) => format!("{e}. The app is now at {}", old.display()),
    })
}

#[cfg(test)]
#[path = "files/tests.rs"]
mod tests;
