//! Which screens the pet is on, and which of its windows the pointer is over. All in points and never in pixels,
//! because one point is the same length on every screen and one pixel is not.

use super::ground::{Ground, Win, cut};

/// The windows of the pet, one for each screen. There are no others, and `capabilities/pet.json` names the same ones.
pub const WINDOWS: [&str; 8] = [
    "pet", "pet-2", "pet-3", "pet-4", "pet-5", "pet-6", "pet-7", "pet-8",
];

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl Area {
    /// How much of it lies in the other one.
    pub fn shared(&self, other: &Area) -> f64 {
        let along = |a: f64, b: f64, c: f64, d: f64| ((a + b).min(c + d) - a.max(c)).max(0.0);
        along(self.x, self.width, other.x, other.width)
            * along(self.y, self.height, other.y, other.height)
    }
    fn has(&self, (x, y): (f64, f64)) -> bool {
        (self.x..self.x + self.width).contains(&x) && (self.y..self.y + self.height).contains(&y)
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Screen {
    pub whole: Area,
    /// Without the menu bar and the Dock, so the pet stands on the Dock.
    pub room: Area,
    pub main: bool,
}

/// The screens that get a window, the main one first. The others keep their order, so a window seldom has to move.
pub fn wanted(mut all: Vec<Screen>, everywhere: bool) -> Vec<Screen> {
    all.sort_by(|a, b| {
        (b.main.cmp(&a.main))
            .then(a.whole.x.total_cmp(&b.whole.x))
            .then(a.whole.y.total_cmp(&b.whole.y))
    });
    // Two screens that show the same are one place, and two pets there would stand on each other.
    all.dedup_by(|b, a| (a.whole.x, a.whole.y) == (b.whole.x, b.whole.y));
    all.truncate(if everywhere { WINDOWS.len() } else { 1 });
    all
}

/// Where the pet is, and which window looks after the pointer. The others wait, so that only one has to ask.
#[derive(Default)]
pub struct Places {
    screens: Vec<Screen>,
    minds: Option<usize>,
    /// The screen you use, where the pet walks.
    walks: Option<usize>,
}

pub enum Pointer {
    /// From the top left of the window that asked.
    Here(f64, f64),
    /// Over the screen of another window, which looks after it from now on. `new` when it has to be told.
    Elsewhere { new: bool },
}

impl Places {
    /// The windows on the screen of one window of the pet, and whether it now walks on another screen than before.
    pub fn ground(&mut self, window: &str, seen: &[Win]) -> Option<(Ground, bool)> {
        let me = WINDOWS.iter().position(|w| *w == window)?;
        let screen = self.screens.get(me)?;
        let front = seen.first();
        // The screen that has most of the window you use. Without one, or on a screen without a pet, the main one.
        let used = front.map_or(0, |win| {
            let share = |s: &Screen| s.whole.shared(&win.at);
            let most = self.screens.iter().map(share).fold(0.0, f64::max);
            (self.screens.iter().position(|s| share(s) == most)).unwrap_or(0)
        });
        let moved = self.walks.replace(used).is_some_and(|was| was != used);
        let windows = cut(seen, &screen.room);
        let ground = Ground {
            front: front
                .filter(|f| used == me && windows.iter().any(|w| w.id == f.id))
                .map(|f| f.id),
            windows,
            walks: used == me,
        };
        Some((ground, moved))
    }

    pub fn set(&mut self, screens: Vec<Screen>) {
        *self = Self {
            screens,
            minds: None,
            walks: None,
        };
    }

    pub fn pointer(&mut self, window: &str, at: (f64, f64)) -> Option<Pointer> {
        let me = WINDOWS.iter().position(|w| *w == window)?;
        let room = self.screens.get(me)?.room;
        let there = self.screens.iter().position(|s| s.whole.has(at));
        // On a screen without a pet nobody else could look after it.
        let to = there.unwrap_or(me);
        let new = self.minds.replace(to) != Some(to);
        Some(if to == me {
            Pointer::Here(at.0 - room.x, at.1 - room.y)
        } else {
            Pointer::Elsewhere { new }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn screen(x: f64, y: f64, main: bool) -> Screen {
        let whole = Area {
            x,
            y,
            width: 1000.0,
            height: 800.0,
        };
        let room = Area {
            y: y + 25.0,
            height: 700.0,
            ..whole
        };
        Screen { whole, room, main }
    }
    fn at(places: &mut Places, window: &str, x: f64, y: f64) -> Option<(f64, f64)> {
        match places.pointer(window, (x, y)) {
            Some(Pointer::Here(x, y)) => Some((x, y)),
            _ => None,
        }
    }

    #[test]
    fn every_screen_gets_one_window_and_the_main_one_is_first() {
        let (left, main, right) = (
            screen(-1000.0, 0.0, false),
            screen(0.0, 0.0, true),
            screen(1000.0, -200.0, false),
        );
        let all = vec![right, left, main];
        assert_eq!(wanted(all.clone(), true), [main, left, right]);
        assert_eq!(wanted(all, false), [main]);
        assert_eq!(wanted(vec![main, screen(0.0, 0.0, false)], true), [main]);
        assert_eq!(wanted(vec![], true), []);
        let many = (0..20).map(|n| screen(f64::from(n) * 1000.0, 0.0, n == 0));
        assert_eq!(wanted(many.collect(), true).len(), WINDOWS.len());
    }

    #[test]
    fn the_pointer_is_counted_from_the_window_on_its_own_screen() {
        let mut places = Places::default();
        places.set(vec![screen(0.0, 0.0, true), screen(1000.0, -200.0, false)]);
        assert_eq!(at(&mut places, "pet", 300.0, 125.0), Some((300.0, 100.0)));
        assert_eq!(at(&mut places, "pet-2", 300.0, 125.0), None);
        assert_eq!(at(&mut places, "pet-2", 1300.0, 0.0), Some((300.0, 175.0)));
        assert_eq!(at(&mut places, "pet", 1300.0, 0.0), None);
        // The menu bar belongs to the screen too.
        assert_eq!(at(&mut places, "pet", 300.0, 0.0), Some((300.0, -25.0)));
        // The first point of the next screen is not the last of this one.
        assert_eq!(at(&mut places, "pet", 1000.0, 0.0), None);
        // Taken away meanwhile, or never there.
        assert_eq!(at(&mut places, "pet-3", 300.0, 125.0), None);
        assert_eq!(at(&mut places, "main", 300.0, 125.0), None);
    }

    #[test]
    fn the_other_window_is_told_once_that_the_pointer_came() {
        let mut places = Places::default();
        places.set(vec![screen(0.0, 0.0, true), screen(1000.0, 0.0, false)]);
        let mut told = |window: &str, x: f64| {
            matches!(
                places.pointer(window, (x, 100.0)),
                Some(Pointer::Elsewhere { new: true })
            )
        };
        assert!(!told("pet", 10.0));
        assert!(told("pet", 1010.0));
        assert!(!told("pet", 1010.0));
        assert!(!told("pet-2", 1010.0));
        assert!(told("pet-2", 10.0));
    }

    fn win(id: u32, x: f64, y: f64) -> Win {
        let (width, height) = (400.0, 300.0);
        let at = Area {
            x,
            y,
            width,
            height,
        };
        Win { id, at }
    }

    #[test]
    fn each_screen_gets_its_own_windows_counted_from_its_own_corner() {
        let mut places = Places::default();
        places.set(vec![screen(0.0, 0.0, true), screen(-1000.0, -200.0, false)]);
        // The first lies over both, with more of it on the main one.
        let seen = [win(7, -100.0, 125.0), win(8, -900.0, 25.0)];
        let (main, _) = places.ground("pet", &seen).unwrap();
        assert_eq!((main.front, main.walks), (Some(7), true));
        let at = |g: &Ground| (g.windows.iter().map(|w| (w.id, w.x, w.y))).collect::<Vec<_>>();
        assert_eq!(at(&main), [(7, -100.0, 100.0)]);
        let (left, _) = places.ground("pet-2", &seen).unwrap();
        assert_eq!((left.front, left.walks), (None, false));
        assert_eq!(at(&left), [(7, 900.0, 300.0), (8, 100.0, 200.0)]);
        assert!(places.ground("pet-3", &seen).is_none());
        assert!(places.ground("main", &seen).is_none());
    }

    #[test]
    fn it_walks_on_one_screen_at_a_time_and_says_once_when_that_changes() {
        let mut places = Places::default();
        places.set(vec![screen(0.0, 0.0, true), screen(1000.0, 0.0, false)]);
        let (here, there) = ([win(1, 100.0, 100.0)], [win(2, 1100.0, 100.0)]);
        let mut walks = |window: &str, seen: &[Win]| {
            let (ground, moved) = places.ground(window, seen).unwrap();
            (ground.walks, moved)
        };
        assert_eq!(walks("pet", &here), (true, false));
        assert_eq!(walks("pet-2", &here), (false, false));
        assert_eq!(walks("pet", &there), (false, true));
        assert_eq!(walks("pet-2", &there), (true, false));
        // Without any window, or with the one you use on a screen without a pet, it is the main one.
        assert_eq!(walks("pet", &[]), (true, true));
        assert_eq!(walks("pet", &[win(3, 5000.0, 0.0)]), (true, false));
    }

    #[test]
    fn on_a_screen_without_a_pet_the_pointer_stays_with_the_one_that_asks() {
        let mut places = Places::default();
        places.set(vec![screen(0.0, 0.0, true)]);
        assert_eq!(at(&mut places, "pet", 1300.0, 125.0), Some((1300.0, 100.0)));
    }
}
