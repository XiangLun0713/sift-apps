//! Approving from the watch. The Mac offers it for a PR that you have read, and takes a yes for exactly that and nothing
//! else. A yes only waits here for the window, which looks at everything again and gives you five seconds to undo.

use super::http::Reply;
use crate::pr::PrRef;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::VecDeque;

/// A phone that missed the reply sends the same yes again. Far more than anyone gives in a day.
const REMEMBERED: usize = 200;

/// A PR of which you answered every question, as the window packed it.
#[derive(Deserialize, Serialize)]
pub struct ReadPr {
    pub pr: PrRef,
    pub commit: String,
    pub risk: String,
    pub checks: String,
    /// Why it has to be approved on the Mac. Without it, the watch may ask you.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stays: Option<String>,
    #[serde(flatten)]
    pub rest: serde_json::Map<String, Value>,
}
impl ReadPr {
    /// Looked at here as well, so that a mistake in the window can never offer a high risk.
    fn offered(&self) -> bool {
        self.stays.is_none() && matches!(&*self.risk, "low" | "medium") && self.checks == "passing"
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Yes {
    pub pr: PrRef,
    pub commit: String,
}

/// What came in from the phone.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Said {
    /// Made up by the watch, so that one yes never counts twice.
    pub id: String,
    pub pr: String,
    pub commit: String,
}

/// Made again at each start and never stored: a yes that was lost with it is asked for again.
#[derive(Default)]
pub struct Offers {
    open: Vec<Yes>,
    taken: Vec<Yes>,
    ids: VecDeque<String>,
}
impl Offers {
    /// What is not packed any more is not offered any more, such as an older version of the code.
    pub fn renew(&mut self, read: &[ReadPr]) {
        self.open = read
            .iter()
            .filter(|r| r.offered())
            .map(|r| Yes {
                pr: r.pr.clone(),
                commit: r.commit.clone(),
            })
            .collect();
    }

    /// 409 when the Mac does not offer this now. The reply, and whether it is news.
    pub fn say(&mut self, id: String, yes: &Yes) -> (Reply, bool) {
        if self.ids.contains(&id) {
            return (Reply::status(200), false);
        }
        let Some(at) = self.open.iter().position(|o| o == yes) else {
            return (Reply::status(409), false);
        };
        self.taken.push(self.open.swap_remove(at));
        self.ids.push_back(id);
        if self.ids.len() > REMEMBERED {
            self.ids.pop_front();
        }
        (Reply::status(200), true)
    }

    /// Those the window has not taken yet, oldest first.
    pub fn take(&mut self) -> Vec<Yes> {
        std::mem::take(&mut self.taken)
    }
}
