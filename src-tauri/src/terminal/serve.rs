//! The page of the terminal, at `terminal://localhost`. An address of its own keeps it apart from the main page: they
//! share no storage and hear no messages of each other.

use super::WINDOW;
use tauri::{
    UriSchemeContext, Wry,
    http::{Request, Response, StatusCode, header},
};

pub const ADDRESS: &str = "terminal://localhost/index.html";
/// Only these can be asked for, so no path in a request reaches anything else.
const FILES: [&str; 3] = ["index.html", "index.js", "index.css"];
/// It may load its own script and talk to Sift. Nothing else, and no other page may hold it in a frame. xterm.js writes
/// its colours as styles in the page. A `<style>` in the file itself would switch those off.
const POLICY: &str = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src ipc: http://ipc.localhost; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/// The file for a request, when this window may have it.
fn file(window: &str, path: &str) -> Option<&'static str> {
    let name = path.strip_prefix('/')?;
    let found = FILES.into_iter().find(|f| *f == name)?;
    (window == WINDOW).then_some(found)
}

pub fn page(ctx: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let found = file(ctx.webview_label(), request.uri().path()).and_then(|name| {
        ctx.app_handle()
            .asset_resolver()
            .get(format!("terminal/{name}"))
    });
    let answer = Response::builder()
        .header(header::CONTENT_SECURITY_POLICY, POLICY)
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff");
    let built = match found {
        Some(asset) => answer
            .header(header::CONTENT_TYPE, asset.mime_type)
            .body(asset.bytes),
        None => answer.status(StatusCode::NOT_FOUND).body(vec![]),
    };
    built.unwrap_or_default()
}

/// Nothing leads the page away from its own address.
pub fn stays(url: &tauri::Url) -> bool {
    url.scheme() == WINDOW && url.host_str() == Some("localhost")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_terminal_gets_its_page_and_only_three_files() {
        assert_eq!(file("terminal", "/index.html"), Some("index.html"));
        for path in [
            "",
            "/",
            "/../index.html",
            "/phone/index.html",
            "/index.html/",
            "/%69ndex.html",
        ] {
            assert_eq!(file("terminal", path), None, "{path}");
        }
        for window in ["main", "pet", ""] {
            assert_eq!(file(window, "/index.html"), None, "{window}");
        }
    }

    #[test]
    fn it_never_leaves_its_address() {
        assert!(stays(&ADDRESS.parse().unwrap()));
        for url in [
            "https://example.com/",
            "tauri://localhost/",
            "terminal://example/",
            "file:///tmp/x.html",
        ] {
            assert!(!stays(&url.parse().unwrap()), "{url}");
        }
    }
}
