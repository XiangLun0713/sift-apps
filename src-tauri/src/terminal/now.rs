//! What the main page last said about the panel, and what the page of the terminal is told.

use super::folder::{About, Found, Place};
use crate::pr::PrRef;
use serde::{Deserialize, Serialize};
use tauri::ipc::Channel;

/// The box in the main page, in points from the top left of the window.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct At {
    pub(super) x: f64,
    pub(super) y: f64,
    pub(super) width: f64,
    pub(super) height: f64,
}

impl At {
    pub(super) fn fits(&self) -> bool {
        [self.x, self.y, self.width, self.height]
            .iter()
            .all(|n| n.is_finite() && (0.0..20_000.0).contains(n))
    }
    /// On whole points. In between, macOS draws a pale line where the page only half covers a pixel.
    pub(super) fn whole(&self) -> Self {
        let (x, y) = (self.x.round(), self.y.round());
        Self {
            x,
            y,
            width: (self.x + self.width).round() - x,
            height: (self.y + self.height).round() - y,
        }
    }
}

/// The look of Sift, so that the terminal does not stand out from it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Look {
    pub(super) dark: bool,
    /// In pixels.
    pub(super) code: f64,
    pub(super) text: f64,
}

impl Look {
    pub(super) fn fits(&self) -> bool {
        [self.code, self.text]
            .iter()
            .all(|n| (6.0..=30.0).contains(n))
    }
}

/// The PR you are on, and where a shell for it would start.
pub struct Here {
    pub(super) n: u64,
    pub(super) pr: PrRef,
    pub(super) about: About,
    /// Nothing while it is still being looked for.
    pub(super) found: Option<Result<Found, String>>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Shown {
    pub(super) folder: String,
    pub(super) branch: String,
}

/// The same for the page. It gets no path that it could give back, only how one is written.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Told {
    pub(super) n: u64,
    pub(super) repo: String,
    pub(super) number: u64,
    /// Who wrote it, when it is not you.
    pub(super) author: Option<String>,
    pub(super) yours: Option<Shown>,
    pub(super) own: Option<Shown>,
    pub(super) problem: Option<String>,
}

/// All that the page of the terminal is told, beside the text of its shells.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum News {
    Now {
        shows: bool,
        look: Look,
        here: Option<Box<Told>>,
    },
    Ended {
        id: u64,
    },
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub enum Page {
    #[default]
    None,
    Opening,
    Stands,
}

#[derive(Default)]
pub struct Now {
    pub(super) at: Option<At>,
    pub(super) shows: bool,
    pub(super) look: Look,
    pub(super) here: Option<Here>,
    pub(super) looks: u64,
    pub(super) page: Page,
    /// You asked for the keyboard before the page was there.
    pub(super) keys: bool,
    pub(super) out: Option<Channel<News>>,
    pub(super) last: Option<News>,
}

impl Now {
    pub(super) fn hears(&mut self, out: Channel<News>) {
        (self.out, self.last) = (Some(out), None);
    }
    pub(super) fn send(&self, news: News) {
        if let Some(out) = &self.out {
            let _ = out.send(news);
        }
    }
    /// Where a shell starts. Refused when you have gone to another PR since the page showed this one.
    pub(super) fn place(&self, n: u64, own: bool) -> Result<(PrRef, Place), String> {
        let here = self.here.as_ref().filter(|h| h.n == n);
        let here = here.ok_or("You are on another PR now")?;
        let found = match &here.found {
            Some(Ok(found)) => found,
            Some(Err(why)) => return Err(why.clone()),
            None => return Err("Sift still looks for the folder".into()),
        };
        let place = if own {
            found.own.as_ref()
        } else {
            Some(&found.yours)
        };
        let place = place.ok_or("This PR has no folder of its own")?;
        Ok((here.pr.clone(), place.clone()))
    }
    pub(super) fn visible(&self) -> Option<At> {
        self.at.filter(|_| self.shows)
    }
    /// Where the page is put. It stays out of sight until it is drawn, because an empty one is white.
    pub(super) fn drawn(&self) -> Option<At> {
        (self.visible())
            .filter(|_| self.out.is_some())
            .map(|at| at.whole())
    }
}
