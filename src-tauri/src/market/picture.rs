//! The picture of a theme that can move. It is no text, so the one question for the whole marketplace leaves it out, and it
//! is read when you add the theme. The theme names it by its SHA-256, so no other picture is ever taken for it.

use super::{BRANCH, names::SIFT};
use crate::{feature, github};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::Value;
use sha2::{Digest, Sha256};

feature![market_picture];

const MOST: usize = 256 << 10;
/// In points, each way. A small file can hold a picture that needs far more memory than a Mac has to give.
const WIDEST: usize = 4096;

/// Where it lies. The window names a folder and nothing else.
fn place(folder: &str) -> Result<String, String> {
    let plain = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-';
    if folder.is_empty() || folder.len() > 60 || !folder.chars().all(plain) {
        return Err("This is no theme of the marketplace".into());
    }
    Ok(format!(
        "repos/{}/{}/contents/marketplace/themes/{folder}/picture.webp?ref={}",
        SIFT.0,
        SIFT.1,
        github::encode(BRANCH)
    ))
}

/// How wide and high a WebP is, by its first bytes. None for anything else.
fn size(b: &[u8]) -> Option<(usize, usize)> {
    if b.get(..4)? != b"RIFF" || b.get(8..12)? != b"WEBP" {
        return None;
    }
    let n = |at: usize| b.get(at).map(|&x| usize::from(x));
    match b.get(12..16)? {
        b"VP8 " => Some((
            (n(26)? | n(27)? << 8) & 0x3fff,
            (n(28)? | n(29)? << 8) & 0x3fff,
        )),
        b"VP8L" => {
            let all = n(21)? | n(22)? << 8 | n(23)? << 16 | n(24)? << 24;
            Some(((all & 0x3fff) + 1, (all >> 14 & 0x3fff) + 1))
        }
        b"VP8X" => Some((
            (n(24)? | n(25)? << 8 | n(26)? << 16) + 1,
            (n(27)? | n(28)? << 8 | n(29)? << 16) + 1,
        )),
        _ => None,
    }
}

/// The picture as text once it is the one that was meant.
fn checked(answer: &str, sha: &str) -> Result<String, String> {
    let said: Value = serde_json::from_str(answer).map_err(|e| e.to_string())?;
    let text: String = (said["content"].as_str().unwrap_or_default())
        .split_whitespace()
        .collect();
    let bytes = STANDARD.decode(&text).unwrap_or_default();
    let hex: String = (Sha256::digest(&bytes).iter())
        .map(|b| format!("{b:02x}"))
        .collect();
    if hex != sha {
        return Err("The picture of this theme is another one by now. Open the marketplace again and add it once more.".into());
    }
    match size(&bytes) {
        Some((w, h)) if bytes.len() <= MOST && w <= WIDEST && h <= WIDEST => Ok(text),
        _ => Err("The picture of this theme is none that Sift can show".into()),
    }
}

#[tauri::command(async)]
fn market_picture(folder: String, sha: String) -> Result<String, String> {
    checked(&github::gh(&["api", &place(&folder)?])?, &sha)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn answer(bytes: &[u8]) -> (String, String) {
        let mut text = STANDARD.encode(bytes);
        text.insert(4, '\n');
        let sha = Sha256::digest(bytes)
            .into_iter()
            .map(|b| format!("{b:02x}"));
        (json!({ "content": text }).to_string(), sha.collect())
    }
    /// The first bytes of one that is see-through, of this width.
    fn webp(wide: u8) -> Vec<u8> {
        let mut b = b"RIFF\0\0\0\0WEBPVP8X\0\0\0\0\0\0\0\0".to_vec();
        b.extend([0xff, wide, 0, 0xff, 2, 0]);
        b
    }

    #[test]
    fn only_a_folder_of_the_one_repository_can_be_named() {
        let (owner, name) = SIFT;
        let folder = format!("repos/{owner}/{name}/contents/marketplace/themes/golden-age/");
        assert!(place("golden-age").unwrap().starts_with(&folder));
        for folder in ["", "..", "a/b", "A", "a?ref=x", "é", &"a".repeat(61)] {
            assert!(place(folder).is_err(), "{folder}");
        }
    }

    #[test]
    fn a_picture_is_taken_only_when_it_is_the_one_the_theme_names() {
        let (text, sha) = answer(&webp(3));
        assert_eq!(size(&webp(3)), Some((1024, 768)));
        assert_eq!(checked(&text, &sha), Ok(STANDARD.encode(webp(3))));
        assert!(checked(&text, &sha.replace(|_| true, "0")).is_err());
        assert!(checked("{}", &sha).is_err());
    }

    #[test]
    fn what_is_too_large_or_no_picture_is_refused() {
        for bytes in [
            webp(17),
            b"<svg>".to_vec(),
            [webp(3), vec![0; MOST]].concat(),
        ] {
            let (text, sha) = answer(&bytes);
            assert!(checked(&text, &sha).is_err());
        }
    }
}
