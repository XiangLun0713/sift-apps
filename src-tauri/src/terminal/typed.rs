//! A line that Sift types for you in the terminal. It never presses Enter: you read the line, and run it yourself.

use super::{
    Terminal,
    now::{News, Now},
    tell,
};
use crate::{app::ours, feature, pr::PrRef};
use serde::Deserialize;
use std::time::{Duration, Instant};
use tauri::{AppHandle, State};

feature![type_in_terminal];

/// After this you no longer wait for it, and a line that comes by itself would surprise you.
const SOON: Duration = Duration::from_secs(30);

/// The main page only says which of these it means. The words are here, so nothing that others wrote can become one.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Line {
    Rebase,
}

impl Line {
    /// `on_it` is whether the folder is on the branch of the PR. Elsewhere `gh stack` would take the stack of that
    /// branch.
    fn text(self, pr: &PrRef, on_it: bool) -> String {
        match (self, on_it) {
            (Self::Rebase, true) => "gh stack rebase".into(),
            (Self::Rebase, false) => {
                format!("gh stack checkout {} && gh stack rebase", pr.number)
            }
        }
    }
}

/// What waits until the page of the terminal is there and the folder is found.
#[derive(Debug)]
pub struct Wanted {
    pub(super) pr: PrRef,
    pub(super) line: Line,
    pub(super) since: Instant,
}

impl Now {
    /// The line for the page, once. Only for a PR that is known to be yours, and only where you can see it.
    pub(super) fn typed(&mut self) -> Option<News> {
        self.here.as_ref()?.found.as_ref()?;
        if self.out.is_none() || self.visible().is_none() {
            return None;
        }
        // Whatever comes of it, it is asked for once.
        let wanted = self.wanted.take()?;
        let here = self.here.as_ref().filter(|h| h.pr == wanted.pr)?;
        let yours = here.about.known && here.about.author.is_none();
        let found = here.found.as_ref()?.as_ref().ok()?;
        if !yours || wanted.since.elapsed() > SOON {
            return None;
        }
        Some(News::Type {
            n: here.n,
            own: found.own.is_some(),
            text: wanted
                .line
                .text(&here.pr, found.on_it || found.own.is_some()),
        })
    }
}

/// Types a line in the folder of one of your own PRs, as soon as the terminal shows it.
#[tauri::command]
fn type_in_terminal(
    app: AppHandle,
    terminal: State<'_, Terminal>,
    pr: PrRef,
    line: Line,
) -> Result<(), String> {
    ours(&app, &pr)?;
    terminal.now().wanted = Some(Wanted {
        pr,
        line,
        since: Instant::now(),
    });
    tell(&app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        about::About,
        terminal::{
            folder::{Found, Place},
            now::{At, Here},
        },
    };
    use tauri::ipc::Channel;

    fn pr(number: u64) -> PrRef {
        PrRef {
            owner: "Acme".into(),
            repo: "Web".into(),
            number,
        }
    }
    fn place(folder: &str, branch: &str) -> Place {
        Place {
            folder: folder.into(),
            branch: branch.into(),
        }
    }

    #[test]
    fn it_types_only_a_line_it_knows_in_your_own_stack_and_never_runs_it() {
        let yours = place("/code/web", "main");
        let found = |on_it: bool, own: bool| Found {
            yours: yours.clone(),
            on_it,
            own: own.then(|| place("/code/pr-7", "feat/a")),
        };
        // On the screen, with a page that listens, for a PR that you wrote.
        let ready = |found: Result<Found, String>| {
            let mut now = Now {
                here: Some(Here {
                    n: 3,
                    pr: pr(7),
                    about: About {
                        branch: "feat/a".into(),
                        known: true,
                        ..About::default()
                    },
                    found: Some(found),
                }),
                ..Now::default()
            };
            now.at = Some(At {
                x: 0.0,
                y: 0.0,
                width: 700.0,
                height: 300.0,
            });
            (now.shows, now.room) = (true, (1512.0, 900.0));
            now.hears(Channel::new(|_| Ok(())));
            now.wanted = Some(Wanted {
                pr: pr(7),
                line: Line::Rebase,
                since: Instant::now(),
            });
            now
        };
        let line = |on_it: bool, own: bool| match ready(Ok(found(on_it, own))).typed() {
            Some(News::Type { n: 3, own, text }) => (own, text),
            other => panic!("{other:?}"),
        };
        let there = "gh stack checkout 7 && gh stack rebase";
        assert_eq!(line(true, false), (false, "gh stack rebase".into()));
        assert_eq!(line(false, true), (true, "gh stack rebase".into()));
        assert_eq!(line(false, false), (false, there.into()));
        for all in [line(true, false), line(false, true), line(false, false)] {
            assert!(!all.1.contains(['\n', '\r']));
        }

        // It comes once.
        let mut once = ready(Ok(found(true, false)));
        assert!(once.typed().is_some() && once.typed().is_none());
        // While it is out of sight it waits, and is typed when you see it.
        let mut hidden = ready(Ok(found(true, false)));
        hidden.shows = false;
        assert_eq!(hidden.typed(), None);
        hidden.shows = true;
        assert!(hidden.typed().is_some());

        let never = |change: &dyn Fn(&mut Now)| {
            let mut now = ready(Ok(found(true, false)));
            change(&mut now);
            assert_eq!(now.typed(), None);
            assert!(now.wanted.is_none());
        };
        never(&|now| now.here.as_mut().unwrap().about.author = Some("kim".into()));
        never(&|now| now.here.as_mut().unwrap().about.known = false);
        never(&|now| now.here.as_mut().unwrap().pr = pr(8));
        never(&|now| now.here.as_mut().unwrap().found = Some(Err("not there".into())));
        never(&|now| {
            let long_ago = Instant::now().checked_sub(Duration::from_secs(31));
            now.wanted.as_mut().unwrap().since = long_ago.unwrap();
        });
        for wrong in ["merge", "Rebase", "gh stack rebase", "push", ""] {
            assert!(
                serde_json::from_value::<Line>(wrong.into()).is_err(),
                "{wrong}"
            );
        }
    }
}
