//! PR links from the web: from GitHub, or wrapped by Outlook. The rules are those of `src/links/address.ts`.

use super::{Link, Side, Spot, hex, line, number};
use crate::pr::PrRef;
use tauri::Url;

const WRAPPED: &str = ".safelinks.protection.outlook.com";

/// The address inside Outlook's own. It is only read here, never visited.
fn unwrap(text: &str) -> Option<Url> {
    // Copied from the source of a mail, the parts are joined by &amp;.
    let mut next = text.trim().replace("&amp;", "&");
    // A forwarded mail can be wrapped again.
    for _ in 0..4 {
        let url = Url::parse(&next).ok()?;
        let plain = url.username().is_empty() && url.password().is_none() && url.port().is_none();
        if url.scheme() != "https" || !plain {
            return None;
        }
        if !url.host_str()?.ends_with(WRAPPED) {
            return Some(url);
        }
        next = url.query_pairs().find(|(k, _)| k == "url")?.1.into_owned();
    }
    None
}

fn spot(rest: &str, hash: &str) -> Option<Spot> {
    if let Some(id) = hash.strip_prefix("issuecomment-") {
        return number(id).map(|id| Spot::Comment { id });
    }
    if let Some(id) = hash.strip_prefix("pullrequestreview-") {
        return number(id).map(|id| Spot::Review { id });
    }
    if let Some(file) = hash.strip_prefix("diff-") {
        let mut parts = file.split('-');
        let first = parts.next()?;
        let (id, at) = first.split_at_checked(64)?;
        let at = if at.is_empty() { None } else { Some(line(at)?) };
        // The last line of a range is checked and not used.
        if let Some(last) = parts.next() {
            line(last)?;
        }
        return (parts.next().is_none()).then_some(Spot::File {
            id: hex(id, 64..=64)?,
            line: at.map(|a| a.1),
            side: at.map_or(Side::Right, |a| a.0),
        });
    }
    if let Some(id) = (hash.strip_prefix("discussion_r")).or_else(|| hash.strip_prefix('r')) {
        return number(id).map(|id| Spot::LineComment { id });
    }
    let (page, id) = rest.trim_end_matches('/').split_once('/')?;
    (["commits", "changes"].contains(&page))
        .then(|| hex(id, 7..=40))?
        .map(|id| Spot::Commit { id })
}

impl Link {
    /// The PR behind a web address, straight from GitHub or wrapped by Outlook. Everything else in it is dropped.
    pub fn from_web(text: &str) -> Option<Self> {
        let url = unwrap(text)?;
        if url.host_str() != Some("github.com") {
            return None;
        }
        let mut parts = url.path().strip_prefix('/')?.splitn(5, '/');
        let (owner, repo) = (parts.next()?, parts.next()?);
        if parts.next()? != "pull" {
            return None;
        }
        let pr = PrRef::parse(&format!("sift://pr/{owner}/{repo}/{}", parts.next()?))?;
        let spot = spot(
            parts.next().unwrap_or_default(),
            url.fragment().unwrap_or_default(),
        );
        Some(Self { pr, spot })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn reads_the_same_links_as_the_interface() {
        let all: Value =
            serde_json::from_str(include_str!("../../../src/links/cases.json")).unwrap();
        for c in all["spots"].as_array().unwrap() {
            let part = |v: &Value| v.as_str().unwrap().to_owned();
            let web = part(&all["pr"]) + &part(&c["end"]);
            let sift = format!("sift://pr/acme/web.app/42{}", part(&c["sift"]));
            let link = Link::from_sift(&sift);
            assert_eq!(Link::from_web(&web), link, "{web}");
            let mut wrapped = Url::parse(&format!("https://eur03{WRAPPED}/")).unwrap();
            wrapped
                .query_pairs_mut()
                .append_pair("url", &web)
                .append_pair("data", "05|robin@example.com");
            assert_eq!(Link::from_web(wrapped.as_str()), link);
        }
        for no in all["refused"].as_array().unwrap() {
            assert_eq!(Link::from_web(no.as_str().unwrap()), None, "{no}");
        }
    }
}
