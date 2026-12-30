//! Which version may come to you, and when Sift looks again. Nothing in here touches the network or a file.

use semver::Version;

const HOUR: u64 = 60 * 60;
pub const DAY: u64 = 24 * HOUR;

/// What you chose, as far as it says which versions are for you.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Wish {
    pub beta: bool,
    /// The version you went back from. Only one that is newer comes by itself.
    pub left: Option<Version>,
    /// You pressed the button, so also the one you went back from is an answer.
    pub asked: bool,
}

/// Whether a version on a list is one to load. Never an older one, and a beta only for who chose betas, also when it
/// stands on the wrong list by mistake.
pub fn wanted(mine: &Version, found: &Version, wish: &Wish) -> bool {
    let not_left = wish.asked || wish.left.as_ref().is_none_or(|left| found > left);
    found > mine && (wish.beta || found.pre.is_empty()) && not_left
}

/// How long to wait before the next look. After each failure in a row it is longer, up to a day.
pub fn wait(failures: u32) -> u64 {
    match failures {
        0 => DAY,
        1 => HOUR / 4,
        2 => HOUR,
        3 => 4 * HOUR,
        _ => DAY,
    }
}

/// How much of a file is here, in steps of 5 percent, because each step draws the page again.
pub fn far(here: u64, size: Option<u64>) -> Option<u64> {
    let size = size.filter(|s| *s > 0)?;
    Some((here.min(size) * 20 / size) * 5)
}

/// As people say it: `1.3.0` is 1.3, and `1.3.0-beta.2` is 1.3 beta 2.
pub fn name(v: &Version) -> String {
    let mut said = format!("{}.{}", v.major, v.minor);
    if v.patch > 0 {
        said.push_str(&format!(".{}", v.patch));
    }
    if !v.pre.is_empty() {
        said.push_str(&format!(" {}", v.pre.as_str().replace('.', " ")));
    }
    said
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(text: &str) -> Version {
        Version::parse(text).unwrap()
    }

    /// The versions out of a made-up list that would be loaded.
    fn out_of(all: &[&'static str], mine: &str, wish: &Wish) -> Vec<&'static str> {
        (all.iter().copied())
            .filter(|found| wanted(&v(mine), &v(found), wish))
            .collect()
    }

    const LIST: [&str; 6] = [
        "1.1.0",
        "1.2.0",
        "1.2.1",
        "1.3.0-beta.1",
        "1.3.0-beta.2",
        "1.3.0",
    ];

    #[test]
    fn only_a_newer_version_comes_and_a_beta_only_when_you_chose_betas() {
        let finished = Wish::default();
        assert_eq!(out_of(&LIST, "1.2.0", &finished), ["1.2.1", "1.3.0"]);
        assert!(out_of(&LIST, "1.3.0", &finished).is_empty());
        let beta = Wish {
            beta: true,
            ..Wish::default()
        };
        assert_eq!(
            out_of(&LIST, "1.2.1", &beta),
            ["1.3.0-beta.1", "1.3.0-beta.2", "1.3.0"]
        );
        assert_eq!(out_of(&LIST, "1.3.0-beta.2", &beta), ["1.3.0"]);
    }

    #[test]
    fn from_beta_back_to_finished_waits_for_a_newer_one_and_never_goes_down() {
        let wish = Wish::default();
        assert_eq!(out_of(&LIST, "1.3.0-beta.1", &wish), ["1.3.0"]);
        assert!(out_of(&LIST[..5], "1.3.0-beta.1", &wish).is_empty());
    }

    #[test]
    fn the_version_you_left_comes_only_when_you_ask() {
        let mut wish = Wish {
            left: Some(v("1.2.1")),
            ..Wish::default()
        };
        assert_eq!(out_of(&LIST, "1.2.0", &wish), ["1.3.0"]);
        assert!(out_of(&LIST[..3], "1.2.0", &wish).is_empty());
        wish.asked = true;
        assert_eq!(out_of(&LIST[..3], "1.2.0", &wish), ["1.2.1"]);
    }

    #[test]
    fn each_failure_waits_longer_and_an_answer_starts_again() {
        let waits: Vec<u64> = (1..6).map(wait).collect();
        assert!(waits.is_sorted() && waits[0] == 900 && waits[4] == DAY);
        assert_eq!(wait(0), DAY);
    }

    #[test]
    fn a_download_says_how_far_it_is_when_its_size_is_known() {
        let at = [0, 49, 50, 999, 1000, 1200].map(|here| far(here, Some(1000)));
        assert_eq!(at, [0, 0, 5, 95, 100, 100].map(Some));
        assert_eq!((far(10, None), far(10, Some(0))), (None, None));
    }

    #[test]
    fn a_version_is_named_as_people_say_it() {
        for (text, said) in [
            ("1.3.0", "1.3"),
            ("1.3.1", "1.3.1"),
            ("2.0.0", "2.0"),
            ("1.3.0-beta.2", "1.3 beta 2"),
        ] {
            assert_eq!(name(&v(text)), said);
        }
    }
}
