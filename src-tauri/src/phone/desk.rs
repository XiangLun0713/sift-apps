//! What a phone can ask of this Mac: the page itself, pairing, the packed queue, handing in answers, and a yes to a PR
//! that the Mac offers to the watch.

use super::{
    Phones,
    http::{Reply, Request},
    kept::Answer,
    random,
    yes::{Said, Yes},
};
use crate::{
    pr::{PrRef, is_name},
    store::Store,
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::time::{Duration, SystemTime};

/// Long enough to put the page on the Home Screen first.
const CODE_LASTS: Duration = Duration::from_secs(10 * 60);
const TRIES: u8 = 5;
/// The files of the page. Nothing else can be asked for by name.
const FILES: [&str; 5] = ["index.html", "index.js", "index.css", "sw.js", "icon.png"];
const MOST_TEXT: usize = 10_000;
/// An open page does this three times a minute, so it is not worth a line in the log.
pub const FETCHED: &str = "fetched the queue";

/// Eight digits that pair one phone. After five wrong tries it is worth nothing.
pub struct Code {
    pub digits: String,
    pub until: SystemTime,
    tries: u8,
}
impl Code {
    pub fn new() -> Result<Self, String> {
        let n = u64::from_le_bytes(random()?);
        Ok(Self {
            digits: format!("{:08}", n % 100_000_000),
            until: SystemTime::now() + CODE_LASTS,
            tries: TRIES,
        })
    }
    pub fn holds(&self) -> bool {
        self.tries > 0 && SystemTime::now() < self.until
    }
    pub const fn lasts() -> Duration {
        CODE_LASTS
    }
}

/// A PR as the window packed it. Only the name is looked at here, to keep other repositories out.
#[derive(Deserialize, Serialize)]
pub struct Packed {
    pub pr: PrRef,
    #[serde(flatten)]
    pub rest: serde_json::Map<String, Value>,
}

pub struct Page {
    pub body: Vec<u8>,
    pub kind: String,
}

pub struct Desk<'a> {
    pub store: &'a Store,
    pub phones: &'a Phones,
    /// Whether its repository is one you allow. `None` while the settings cannot be read.
    pub has: &'a dyn Fn(&PrRef) -> Option<bool>,
    pub page: &'a dyn Fn(&str) -> Option<Page>,
}

#[derive(Deserialize)]
struct Pairing {
    code: String,
    name: String,
}
#[derive(Deserialize)]
struct HandedIn {
    answers: Vec<Answer>,
}

fn hash(key: &str) -> String {
    let sum = Sha256::digest(key.as_bytes());
    sum.iter().map(|b| format!("{b:02x}")).collect()
}

/// A PR named as `keyOf` names it.
fn named(key: &str) -> Option<PrRef> {
    let (repo, number) = key.split_once('#')?;
    let (owner, repo) = repo.split_once('/')?;
    PrRef::parse(&format!("sift://pr/{owner}/{repo}/{number}"))
}

impl Desk<'_> {
    /// The reply, and what happened if the window or the log should hear of it.
    pub fn answer(&self, r: &Request) -> (Reply, Option<String>) {
        match (&*r.method, &*r.path) {
            ("POST", "/pair") => self.pair(&r.body),
            ("GET", "/bag") | ("POST", "/answers" | "/yes") => {
                let phone = r.key.as_deref().map(hash);
                match phone.as_ref().and_then(|k| self.store.phone_with(k)) {
                    // The phone throws away what it holds when it hears this.
                    None => {
                        let told = phone.is_some_and(|k| self.store.told_phone(&k));
                        (
                            Reply::status(401),
                            told.then(|| "told that it is unpaired".into()),
                        )
                    }
                    Some(_) if r.path == "/yes" => self.yes(&r.body),
                    Some(_) if r.method == "POST" => self.hand_in(&r.body),
                    Some(id) => self.bag(id),
                }
            }
            ("GET", path) => {
                let name = path.trim_start_matches('/');
                let name = if name.is_empty() { "index.html" } else { name };
                let found = FILES.contains(&name).then(|| (self.page)(name)).flatten();
                let reply = found.map_or_else(
                    || Reply::status(404),
                    |p| Reply {
                        status: 200,
                        kind: p.kind,
                        body: p.body,
                    },
                );
                (reply, None)
            }
            _ => (Reply::status(405), None),
        }
    }

    fn pair(&self, body: &[u8]) -> (Reply, Option<String>) {
        let Ok(asked) = serde_json::from_slice::<Pairing>(body) else {
            return (Reply::status(400), None);
        };
        // Held to the end, so that two phones cannot use one code.
        let mut now = self.phones.code.lock().unwrap();
        let Some(code) = now.as_mut().filter(|c| c.holds()) else {
            return (Reply::status(410), None);
        };
        if code.digits != asked.code {
            code.tries -= 1;
            let left = code.tries;
            return (
                Reply::json(403, json!({ "left": left }).to_string()),
                Some(format!("a wrong code, {left} tries left")),
            );
        }
        let name: String = asked
            .name
            .chars()
            .filter(|c| !c.is_control())
            .take(40)
            .collect();
        let name = if name.trim().is_empty() {
            "Phone"
        } else {
            name.trim()
        };
        let made = random::<32>().and_then(|k| {
            let key = URL_SAFE_NO_PAD.encode(k);
            self.store.pair_phone(name, &hash(&key)).map(|()| key)
        });
        match made {
            Ok(key) => {
                *now = None;
                let reply = json!({ "key": key }).to_string();
                (Reply::json(200, reply), Some("paired".into()))
            }
            Err(e) => (Reply::status(500), Some(format!("not paired: {e}"))),
        }
    }

    fn bag(&self, phone: i64) -> (Reply, Option<String>) {
        let bag = self.phones.bag.lock().unwrap().clone();
        match bag.and_then(|b| self.still_allowed(&b)) {
            Some(bag) => {
                self.store.saw_phone(phone);
                (Reply::json(200, bag), Some(FETCHED.into()))
            }
            // Sift has just started and the window is still packing, or your settings cannot be read.
            None => (Reply::status(503), None),
        }
    }

    /// The bag can be older than your list, and a repository leaves the phone as soon as you take it off.
    fn still_allowed(&self, bag: &str) -> Option<String> {
        let mut bag: Value = serde_json::from_str(bag).ok()?;
        for part in ["prs", "read"] {
            let Some(all) = bag.get_mut(part).and_then(Value::as_array_mut) else {
                continue;
            };
            let mut kept = Vec::new();
            for one in all.drain(..) {
                let pr = PrRef::deserialize(&one["pr"]).ok()?;
                if (self.has)(&pr)? {
                    kept.push(one);
                }
            }
            *all = kept;
        }
        Some(bag.to_string())
    }

    /// Only for what this Mac offers at this moment. The window approves, after a look of its own.
    fn yes(&self, body: &[u8]) -> (Reply, Option<String>) {
        let Ok(said) = serde_json::from_slice::<Said>(body) else {
            return (Reply::status(400), None);
        };
        let Some(pr) = named(&said.pr).filter(|_| is_name(&said.id)) else {
            return (Reply::status(400), None);
        };
        match (self.has)(&pr) {
            Some(true) => {}
            Some(false) => return (Reply::status(409), None),
            None => return (Reply::status(503), None),
        }
        let yes = Yes {
            pr,
            commit: said.commit,
        };
        let (reply, news) = self.phones.offers.lock().unwrap().say(said.id, &yes);
        (reply, news.then(|| "said yes to a PR".into()))
    }

    /// Takes in answers and does nothing else with them. The window puts them in your review.
    fn hand_in(&self, body: &[u8]) -> (Reply, Option<String>) {
        let Ok(HandedIn { answers }) = serde_json::from_slice(body) else {
            return (Reply::status(400), None);
        };
        // Refusing them now would lose them, because the phone lets go of what it handed in.
        let unknown = |a: &Answer| named(&a.pr).is_some_and(|pr| (self.has)(&pr).is_none());
        if answers.iter().any(unknown) {
            let why = "answers have to wait, the settings cannot be read";
            return (Reply::status(503), Some(why.into()));
        }
        let good = |a: &Answer| {
            is_name(&a.id)
                && is_name(&a.question)
                && a.commit.len() <= 64
                && a.commit.chars().all(|c| c.is_ascii_hexdigit())
                && a.text.len() <= MOST_TEXT
                && named(&a.pr).is_some_and(|pr| (self.has)(&pr) == Some(true))
        };
        // One that can never be right would come back for ever, so the phone may let go of all of them.
        let kept: Vec<Answer> = answers.into_iter().filter(|a| good(a)).collect();
        match self.store.keep_answers(&kept) {
            Ok(()) => (
                Reply::status(200),
                Some(format!("handed in {} answers", kept.len())),
            ),
            Err(e) => (
                Reply::status(500),
                Some(format!("answers were not stored: {e}")),
            ),
        }
    }
}
