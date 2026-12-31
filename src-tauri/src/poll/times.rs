//! When Sift checks GitHub by itself: how many minutes apart, for each hour of the week.

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

/// Minutes from one check to the next, by day from Monday and by hour. 0 is an hour without checks.
type Week = [[u16; 24]; 7];

const START: u16 = 5;
const AWAY: u16 = 15;
const MOST: u16 = 720;
/// After a check that failed, such as when the network is not back yet.
const RETRY: u64 = 30;
/// Coming back to Sift checks nothing again so soon after the last check, until you choose other minutes.
const FRESH: u16 = 5;
const HOUR: i64 = 3600;
const DAY: i64 = 24 * HOUR;

/// What makes Sift check GitHub by itself.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum By {
    /// The week.
    #[default]
    Schedule,
    /// You, by coming back to its window.
    Back,
    /// Nothing.
    Off,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Times {
    /// The week and `away` stay as they were while this is something else, for the way back. Ask `by()` instead.
    by: By,
    /// The quick choice that the week is made from, unless you set single hours. Only the interface reads it.
    pub quick: Value,
    pub week: Week,
    /// The fewest minutes while the window is out of sight. Null means the same as in sight, and 0 no checks at all.
    pub away: Option<u16>,
    /// The fewest minutes from the last check to one because you came back.
    fresh: u16,
}

impl Default for Times {
    fn default() -> Self {
        Self {
            by: By::Schedule,
            // The interface starts with a choice that gives the same week.
            quick: Value::Null,
            week: [[START; 24]; 7],
            away: Some(AWAY),
            fresh: FRESH,
        }
    }
}

/// What cannot be read gets the value it started with, so a broken file never means that nothing is checked again.
impl<'de> Deserialize<'de> for Times {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        let said = Value::deserialize(from)?;
        let start = Self::default();
        let minutes = |v: &Value| u16::try_from(v.as_u64()?).ok().filter(|m| *m <= MOST);
        let week = Week::deserialize(&said["week"]).ok();
        Ok(Self {
            // Sift 1.1 did not have it, and always went by the week.
            by: By::deserialize(&said["by"]).unwrap_or_default(),
            quick: said["quick"].clone(),
            week: week
                .filter(|w| w.iter().flatten().all(|m| *m <= MOST))
                .unwrap_or(start.week),
            away: match said.get("away") {
                Some(Value::Null) => None,
                Some(v) => minutes(v).or(start.away),
                None => start.away,
            },
            // Sift 1.3 did not have it, and always waited five minutes.
            fresh: (minutes(&said["fresh"]).filter(|m| *m > 0)).unwrap_or(FRESH),
        })
    }
}

/// The last check, in seconds since 1970.
#[derive(Clone, Copy, Debug)]
pub struct Last {
    pub at: u64,
    pub failed: bool,
}

/// The next check, when it is not simply a few minutes away.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Later {
    /// In seconds. Nothing when checks are off.
    pub at: Option<u64>,
    /// GitHub said that it was asked too often.
    pub limited: bool,
}

impl Times {
    /// What Sift goes by. A week with every hour off is off, however it came about.
    pub fn by(&self) -> By {
        match self.by {
            By::Schedule if self.week.iter().flatten().all(|m| *m == 0) => By::Off,
            by => by,
        }
    }

    /// Seconds between two checks at this local time, or nothing while there are none.
    fn wait(&self, local: i64, seen: bool) -> Option<u64> {
        // 1 January 1970 was a Thursday.
        let day = (local.div_euclid(DAY) + 3).rem_euclid(7);
        let hour = local.rem_euclid(DAY) / HOUR;
        let minutes = match self.week[day as usize][hour as usize] {
            0 => return None,
            here if seen => here,
            here => match self.away {
                Some(0) => return None,
                away => here.max(away.unwrap_or(here)),
            },
        };
        Some(u64::from(minutes) * 60)
    }

    /// An hour of the schedule that is off. Without a schedule there is none, because each check is one you brought about.
    /// `zone` gives the seconds that local time is ahead of UTC.
    pub fn quiet(&self, now: u64, zone: impl Fn(u64) -> i64) -> bool {
        self.by() == By::Schedule && self.wait(now as i64 + zone(now), true).is_none()
    }

    /// Whether nothing is asked by itself now: an hour that is off, or out of sight when you chose none there. It follows
    /// `next`, so whatever stops the checks stops this too.
    pub fn rests(&self, now: u64, seen: bool, zone: impl Fn(u64) -> i64) -> bool {
        self.next(None, seen, 0, now, zone) != Some(now)
    }

    /// Whether you coming back to the window is a reason to check now.
    pub fn back(&self, last: Option<Last>, hold: u64, now: u64) -> bool {
        let fresh = last.is_some_and(|l| {
            let wait = if l.failed {
                RETRY
            } else {
                u64::from(self.fresh) * 60
            };
            // A clock that was set back counts as due.
            l.at <= now && now - l.at < wait
        });
        self.by() == By::Back && !fresh && hold <= now
    }

    /// When the next check of the schedule is due, which is now or in the past if it is due already. Nothing when it never is.
    /// `seen` says whether the window is in sight, and before `hold` GitHub does not want to be asked.
    pub fn next(
        &self,
        last: Option<Last>,
        seen: bool,
        hold: u64,
        now: u64,
        zone: impl Fn(u64) -> i64,
    ) -> Option<u64> {
        if self.by() != By::Schedule {
            return None;
        }
        let mut at = now;
        // From one local hour to the next. Asking the zone each time takes care of summer time.
        for _ in 0..=8 * 24 {
            let local = at as i64 + zone(at);
            let end = at + (HOUR - local.rem_euclid(HOUR)) as u64;
            if let Some(wait) = self.wait(local, seen) {
                let due = match last {
                    // A clock that was set back counts as due.
                    Some(l) if l.at <= now => l.at + if l.failed { RETRY } else { wait },
                    _ => now,
                };
                let due = due.max(hold).max(at);
                if due < end {
                    return Some(due);
                }
            }
            at = end;
        }
        None
    }

    /// What the title bar says about the next check, for a window in sight.
    pub fn later(
        &self,
        last: Option<Last>,
        hold: u64,
        now: u64,
        zone: impl Fn(u64) -> i64,
    ) -> Option<Later> {
        match self.by() {
            By::Schedule => {}
            By::Back => return None,
            By::Off => {
                return Some(Later {
                    at: None,
                    limited: false,
                });
            }
        }
        let at = self.next(last, true, hold, now, &zone);
        let limited = hold > now;
        let usual = self.wait(now as i64 + zone(now), true);
        let soon = at.zip(usual).is_some_and(|(at, usual)| at <= now + usual);
        (limited || !soon).then_some(Later { at, limited })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Monday 5 January 2026, 00:00 UTC.
    const MONDAY: u64 = 1_767_571_200;
    const H: u64 = 3600;
    const UTC: fn(u64) -> i64 = |_| 0;

    fn at(day: u64, hour: u64, minute: u64) -> u64 {
        MONDAY + day * 24 * H + hour * H + minute * 60
    }
    fn ok(at: u64) -> Option<Last> {
        Some(Last { at, failed: false })
    }
    /// Weekdays from 9 to 18 every 5 minutes, and nothing else.
    fn office() -> Times {
        let mut week = [[0; 24]; 7];
        for day in &mut week[..5] {
            day[9..18].fill(5);
        }
        Times {
            week,
            ..Times::default()
        }
    }

    #[test]
    fn starts_as_it_always_was_and_checks_soon_after_a_failure() {
        let t = Times::default();
        let from = at(0, 10, 0);
        let next = |last, now| t.next(last, true, 0, now, UTC);
        assert_eq!(next(None, from), Some(from));
        assert_eq!(next(ok(from), from + 299), Some(from + 300));
        assert!(next(ok(from), from + 8000) <= Some(from + 8000));
        let failed = Some(Last {
            at: from,
            failed: true,
        });
        assert_eq!(next(failed, from + 1), Some(from + 30));
        // The clock was set back.
        assert_eq!(next(ok(from), from - 100), Some(from - 100));
    }

    #[test]
    fn an_hour_that_is_off_waits_for_the_next_one_over_midnight_and_the_weekend() {
        let t = office();
        let next = |last, now| t.next(ok(last), true, 0, now, UTC);
        assert_eq!(next(at(0, 17, 58), at(0, 17, 59)), Some(at(1, 9, 0)));
        assert_eq!(next(at(0, 17, 58), at(1, 0, 0)), Some(at(1, 9, 0)));
        assert_eq!(next(at(4, 17, 58), at(4, 18, 0)), Some(at(7, 9, 0)));
        assert_eq!(next(at(6, 23, 59), at(7, 0, 0)), Some(at(7, 9, 0)));
        assert!(t.quiet(at(5, 10, 0), UTC) && t.quiet(at(0, 8, 59), UTC));
        assert!(!t.quiet(at(0, 9, 0), UTC) && t.quiet(at(0, 18, 0), UTC));
        // Also after a failure, and when Sift starts.
        let failed = Some(Last {
            at: at(0, 17, 59) + 50,
            failed: true,
        });
        assert_eq!(
            t.next(failed, true, 0, at(0, 18, 0), UTC),
            Some(at(1, 9, 0))
        );
        assert_eq!(t.next(None, true, 0, at(5, 3, 0), UTC), Some(at(7, 9, 0)));
    }

    #[test]
    fn a_sleep_over_several_hours_ends_in_one_check() {
        let t = office();
        // Looked at every ten seconds, but for the nap from Monday 11:00 to Tuesday 12:00.
        let (mut now, mut last, mut checks) = (at(0, 10, 50), None, vec![]);
        while now < at(1, 12, 7) {
            if t.next(last, true, 0, now, UTC)
                .is_some_and(|due| due <= now)
            {
                checks.push(now);
                last = ok(now);
            }
            now += 10;
            if now == at(0, 11, 0) {
                now = at(1, 12, 0);
            }
        }
        let want = [at(0, 10, 50), at(0, 10, 55), at(1, 12, 0), at(1, 12, 5)];
        assert_eq!(checks, want);
    }

    #[test]
    fn an_hour_has_its_own_minutes_and_a_long_wait_ends_with_its_hour() {
        let mut t = Times::default();
        t.week[0][10] = 720;
        t.week[0][11] = 30;
        let next = |last, now| t.next(ok(last), true, 0, now, UTC);
        assert_eq!(next(at(0, 9, 58), at(0, 9, 59)), Some(at(0, 11, 0)));
        assert_eq!(next(at(0, 11, 0), at(0, 11, 1)), Some(at(0, 11, 30)));
        assert_eq!(next(at(0, 11, 50), at(0, 11, 51)), Some(at(0, 12, 0)));
        t.week = [[720; 24]; 7];
        let half_a_day = t.next(ok(at(0, 20, 0)), true, 0, at(0, 20, 1), UTC);
        assert_eq!(half_a_day, Some(at(1, 8, 0)));
    }

    #[test]
    fn goes_by_the_local_clock_also_when_summer_time_starts_and_ends() {
        let t = office();
        // Berlin: UTC+1, and UTC+2 from Sunday 29 March to Sunday 25 October 2026, 01:00 UTC.
        let (spring, autumn) = (1_774_746_000, 1_792_890_000);
        let berlin = |at: u64| {
            if (spring..autumn).contains(&at) {
                7200
            } else {
                3600
            }
        };
        let friday_evening = |change: u64| change - 31 * H;
        let next = |now| t.next(ok(now), true, 0, now, berlin).unwrap();
        // Monday 09:00 is 07:00 UTC in summer and 08:00 UTC in winter.
        assert_eq!(next(friday_evening(spring)), spring + 30 * H);
        assert_eq!(next(friday_evening(autumn)), autumn + 31 * H);
        // The hour that comes twice is checked in both times, and nothing is due in the one that is skipped.
        let mut t = Times {
            week: [[0; 24]; 7],
            ..Times::default()
        };
        t.week[6][2] = 30;
        let next = |now| t.next(ok(now), true, 0, now, berlin);
        assert_eq!(next(autumn - H), Some(autumn - H / 2));
        assert_eq!(next(autumn - 60), Some(autumn + H / 2 - 60));
        assert_eq!(next(spring - 60), Some(spring + 7 * 24 * H - H));
        // A zone that is half an hour off, and one that changed on the way.
        let t = office();
        let next = |now, ahead: i64| t.next(ok(now), true, 0, now, |_| ahead);
        assert_eq!(next(at(0, 20, 0), 19_800), Some(at(1, 3, 30)));
        assert_eq!(next(at(0, 20, 0), 28_800), Some(at(1, 1, 0)));
    }

    #[test]
    fn out_of_sight_it_is_slower_and_never_faster() {
        let mut t = office();
        t.week[0][11] = 60;
        let from = at(0, 10, 0);
        let next = |t: &Times, last, seen| t.next(ok(last), seen, 0, last + 1, UTC);
        assert_eq!(next(&t, from, false), Some(from + 900));
        assert_eq!(next(&t, from, true), Some(from + 300));
        assert_eq!(next(&t, at(0, 11, 0), false), Some(at(0, 12, 0)));
        // Back in sight after ten minutes: the last check is older than what counts now.
        assert!(t.next(ok(from), true, 0, from + 600, UTC) <= Some(from + 600));
        assert!(t.next(ok(from), true, 0, from + 200, UTC) > Some(from + 200));
        t.away = None;
        assert_eq!(next(&t, from, false), Some(from + 300));
        t.away = Some(0);
        assert_eq!(next(&t, from, false), None);
        assert!(t.rests(from, false, UTC) && !t.rests(from, true, UTC));
        assert!(t.rests(at(0, 20, 0), true, UTC));
        // An hour that is off is not made up for by the time out of sight.
        assert!(t.quiet(at(0, 20, 0), UTC) && !t.quiet(from, UTC));
        // With every hour off nothing is asked by itself, at no time.
        t.week = [[0; 24]; 7];
        assert!((0..7 * 24).all(|h| t.rests(at(0, h, 0), true, UTC)));
    }

    #[test]
    fn waits_as_long_as_github_says_and_not_into_an_hour_that_is_off() {
        let t = office();
        let now = at(0, 17, 0);
        let next = |hold| t.next(ok(now), true, hold, now + 1, UTC);
        assert_eq!(next(at(0, 17, 40)), Some(at(0, 17, 40)));
        assert_eq!(next(at(0, 18, 20)), Some(at(1, 9, 0)));
        assert_eq!(next(at(0, 16, 0)), Some(now + 300));
    }

    #[test]
    fn says_when_the_next_check_is_only_if_it_is_not_the_usual() {
        let mut t = office();
        t.week[0][10] = 60;
        let later = |t: &Times, last, now, hold| t.later(ok(last), hold, now, UTC);
        assert_eq!(later(&t, at(0, 9, 0), at(0, 9, 1), 0), None);
        assert_eq!(later(&t, at(0, 10, 20), at(0, 10, 21), 0), None);
        let tomorrow = Some(Later {
            at: Some(at(1, 9, 0)),
            limited: false,
        });
        assert_eq!(later(&t, at(0, 17, 58), at(0, 17, 58), 0), tomorrow);
        assert_eq!(later(&t, at(0, 17, 58), at(0, 23, 0), 0), tomorrow);
        let limited = Some(Later {
            at: Some(at(0, 9, 8)),
            limited: true,
        });
        let hold = at(0, 9, 8);
        assert_eq!(later(&t, at(0, 9, 0), at(0, 9, 1), hold), limited);
        t.week = [[0; 24]; 7];
        let never = Some(Later {
            at: None,
            limited: false,
        });
        assert_eq!(later(&t, at(0, 9, 0), at(0, 9, 1), 0), never);
    }

    #[test]
    fn off_never_checks_and_a_check_you_ask_for_is_not_quiet() {
        let off = Times {
            by: By::Off,
            ..office()
        };
        let empty = Times {
            week: [[0; 24]; 7],
            ..Times::default()
        };
        let never = Some(Later {
            at: None,
            limited: false,
        });
        let failed = Some(Last {
            at: at(0, 9, 0),
            failed: true,
        });
        for t in [off, empty] {
            assert_eq!(t.by(), By::Off);
            for now in [at(0, 9, 0), at(0, 9, 30), at(5, 3, 0), at(20, 12, 0)] {
                for last in [None, ok(at(0, 9, 0)), failed] {
                    for seen in [true, false] {
                        assert_eq!(t.next(last, seen, 0, now, UTC), None);
                        assert!(t.rests(now, seen, UTC));
                    }
                    assert!(!t.back(last, 0, now));
                    assert_eq!(t.later(last, now + 60, now, UTC), never);
                }
                assert!(!t.quiet(now, UTC));
            }
        }
    }

    #[test]
    fn coming_back_checks_once_and_not_again_within_a_few_minutes() {
        let t = Times {
            by: By::Back,
            week: [[0; 24]; 7],
            ..Times::default()
        };
        let from = at(5, 3, 0);
        assert!(t.back(None, 0, from));
        assert!(!t.back(ok(from), 0, from) && !t.back(ok(from), 0, from + 299));
        assert!(t.back(ok(from), 0, from + 300));
        // The clock was set back.
        assert!(t.back(ok(from), 0, from - 100));
        let failed = Some(Last {
            at: from,
            failed: true,
        });
        assert!(!t.back(failed, 0, from + 29) && t.back(failed, 0, from + 30));
        // GitHub said to wait.
        assert!(!t.back(None, from + 60, from) && t.back(None, from + 60, from + 60));
        // Nothing is due without you, no next check is promised, and no hour is quiet.
        for last in [None, ok(from), failed] {
            assert_eq!(t.next(last, true, 0, from + 9000, UTC), None);
            assert_eq!(t.later(last, 0, from + 9000, UTC), None);
        }
        assert!(!t.quiet(from, UTC) && t.rests(from, true, UTC));
        // Your own minutes, and a check that failed is still made up for soon.
        let slow = Times { fresh: 30, ..t };
        assert!(!slow.back(ok(from), 0, from + 1799) && slow.back(ok(from), 0, from + 1800));
        assert!(slow.back(failed, 0, from + 30));
        assert!(!office().back(None, 0, at(0, 10, 0)));
    }

    #[test]
    fn the_schedule_outlives_the_other_two_and_settings_of_1_1_mean_the_same() {
        let read = |v: Value| serde_json::from_value::<Times>(v).unwrap();
        let mut old = serde_json::to_value(office()).unwrap();
        old.as_object_mut().unwrap().remove("by");
        assert_eq!(read(old.clone()), office());
        assert_eq!(read(old.clone()).by(), By::Schedule);
        for (name, by) in [("back", By::Back), ("off", By::Off)] {
            old["by"] = json!(name);
            let kept = read(old.clone());
            assert_eq!((kept.by(), kept.week), (by, office().week));
            assert_eq!(read(serde_json::to_value(&kept).unwrap()), kept);
        }
        for broken in [json!("never"), json!(0), json!(null)] {
            old["by"] = broken;
            assert_eq!(read(old.clone()), office());
        }
        old["week"] = json!(vec![vec![0; 24]; 7]);
        assert_eq!(read(old).by(), By::Off);
    }

    #[test]
    fn what_is_broken_gets_its_start_value_and_the_rest_stays() {
        let read = |v: Value| serde_json::from_value::<Times>(v).unwrap();
        let start = Times::default();
        let mut mine = office();
        mine.quick = json!({ "days": "weekdays" });
        mine.away = None;
        assert_eq!(read(serde_json::to_value(&mine).unwrap()), mine);
        for v in [json!({}), json!(null), json!(7), json!("x"), json!([])] {
            assert_eq!(read(v), start);
        }
        let hours = |n: usize, m: Value| json!(vec![vec![m; n]; 7]);
        for week in [
            json!([]),
            json!(0),
            hours(23, json!(0)),
            hours(24, json!(721)),
            hours(24, json!(-1)),
            hours(24, json!("0")),
            hours(24, json!(null)),
        ] {
            let got = read(json!({ "week": week, "away": 30 }));
            assert_eq!((got.week, got.away), (start.week, Some(30)));
        }
        for away in [json!("x"), json!(-5), json!(100_000), json!([])] {
            let got = read(json!({ "week": mine.week, "away": away }));
            assert_eq!((got.week, got.away), (mine.week, Some(AWAY)));
        }
        assert_eq!(read(json!({ "fresh": 20 })).fresh, 20);
        for fresh in [json!(null), json!(0), json!(721), json!("9"), json!(-1)] {
            assert_eq!(read(json!({ "fresh": fresh })).fresh, FRESH);
        }
    }
}
