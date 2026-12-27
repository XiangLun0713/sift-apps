//! The phone. It gets a packed copy of your queue from this Mac and hands in answers to questions, over the network both
//! are on and nothing else. It cannot comment or merge: an answer only waits in your review on this Mac. A watch behind it
//! can approve what this Mac offers, once you allow that.

mod cert;
mod desk;
mod http;
mod kept;
mod yes;

pub use desk::{Code, Desk, Packed, Page};
pub use kept::{Answer, Paired, TABLES};
pub use yes::{Offers, ReadPr, Yes};

use crate::{
    app::{config, log},
    store::Store,
};
use rustls::{ServerConfig, ServerConnection, StreamOwned, crypto::CryptoProvider};
use std::{
    net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream},
    path::PathBuf,
    process::Command,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};

pub const PORT: u16 = 47438;
/// The window hears this when a phone paired, fetched the queue or answered.
const NEWS: &str = "phone";
/// A phone needs two or three at once.
const MOST: usize = 16;
/// A phone that went out of reach halfway.
const PATIENCE: Duration = Duration::from_secs(10);

#[derive(Default)]
pub struct Phones {
    pub code: Mutex<Option<Code>>,
    /// The queue as the window packed it last. It is made again at each start, so it is never stored.
    pub bag: Mutex<Option<String>>,
    pub offers: Mutex<Offers>,
    /// Set to true to close the port.
    open: Mutex<Option<Arc<AtomicBool>>>,
    problem: Mutex<Option<String>>,
}

impl Phones {
    pub fn problem(&self) -> Option<String> {
        self.problem.lock().unwrap().clone()
    }
}

/// The updater ships this engine already, and another would be a big dependency for traffic that stays on your network.
#[allow(deprecated, reason = "only for having no answer to quantum computers")]
fn engine() -> Arc<CryptoProvider> {
    Arc::new(rustls::crypto::ring::default_provider())
}

/// Fails when the system gives no safe random numbers, and then nothing may go on.
pub fn random<const N: usize>() -> Result<[u8; N], String> {
    let mut bytes = [0; N];
    engine()
        .secure_random
        .fill(&mut bytes)
        .map_err(|_| "This Mac gave no random numbers".to_string())?;
    Ok(bytes)
}

fn dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("phone"))
}

/// The name this Mac has on its own network, such as `studio.local`.
fn name() -> Result<String, String> {
    let out = Command::new("/usr/sbin/scutil")
        .args(["--get", "LocalHostName"])
        .output()
        .map_err(|e| e.to_string())?;
    let name = String::from_utf8_lossy(&out.stdout).trim().to_lowercase();
    let good = |c: char| c.is_ascii_alphanumeric() || c == '-';
    if name.is_empty() || name.len() > 63 || !name.chars().all(good) {
        return Err(
            "This Mac has no name on the network. Give it one in System Settings > General > Sharing.".into(),
        );
    }
    Ok(format!("{name}.local"))
}

/// Where phones find this Mac, once it has a certificate that fits.
pub fn address(app: &AppHandle) -> Result<Option<String>, String> {
    let name = name()?;
    Ok(cert::fits(&dir(app)?, &name).then(|| format!("https://{name}:{PORT}/")))
}

/// What the app on the phone knows this Mac by. The page needs the whole certificate.
pub fn print(app: &AppHandle) -> Option<String> {
    cert::print(&dir(app).ok()?)
}

/// Makes a certificate when there is none that fits, and says where the file for the phone is.
pub fn certificate(app: &AppHandle) -> Result<PathBuf, String> {
    let (dir, name) = (dir(app)?, name()?);
    if !cert::fits(&dir, &name) {
        cert::make(&dir, &name)?;
        log(app, "phone: made a certificate");
        close(app);
        settle(app);
    }
    Ok(cert::for_phone(&dir))
}

fn close(app: &AppHandle) {
    let was = app.state::<Phones>().open.lock().unwrap().take();
    if let Some(stop) = was {
        stop.store(true, Ordering::SeqCst);
        // Accepting only looks at `stop` when someone comes in.
        let _ = TcpStream::connect((Ipv4Addr::LOCALHOST, PORT));
        log(app, "phone: the port is closed");
    }
}

/// Opens the port while a phone is paired or being paired, and closes it otherwise. So it stays shut for everyone who
/// never uses a phone.
pub fn settle(app: &AppHandle) {
    let state = app.state::<Phones>();
    let pairing = state.code.lock().unwrap().as_ref().is_some_and(Code::holds);
    if !pairing && !app.state::<Store>().expects_phones() {
        return close(app);
    }
    let mut open = state.open.lock().unwrap();
    if open.is_some() {
        return;
    }
    let done = listen(app);
    if let Err(e) = &done {
        log(app, &format!("phone: {e}"));
    }
    *state.problem.lock().unwrap() = done.as_ref().err().cloned();
    *open = done.ok();
}

fn listen(app: &AppHandle) -> Result<Arc<AtomicBool>, String> {
    let tls = cert::server(&dir(app)?)?;
    // Closing takes a moment, and a restart may come right after it.
    let door = (0..10)
        .find_map(|_| {
            TcpListener::bind((Ipv4Addr::UNSPECIFIED, PORT))
                .map_err(|_| thread::sleep(Duration::from_millis(100)))
                .ok()
        })
        .ok_or_else(|| {
            format!("Another app uses port {PORT}, so a phone cannot reach Sift. Quit it and start Sift again.")
        })?;
    let stop = Arc::new(AtomicBool::new(false));
    let (app, stopped) = (app.clone(), stop.clone());
    log(&app, "phone: the port is open");
    thread::spawn(move || {
        serve(&door, &tls, &stopped, move |request| {
            let list = config(&app);
            let page = |path: &str| {
                let found = app.asset_resolver().get(format!("phone/{path}"))?;
                Some(Page {
                    body: found.bytes,
                    kind: found.mime_type,
                })
            };
            let desk = Desk {
                store: &app.state::<Store>(),
                phones: &app.state::<Phones>(),
                has: &|pr| list.as_ref().ok().map(|c| c.has(&pr.owner, &pr.repo)),
                page: &page,
            };
            let (reply, news) = desk.answer(&request);
            if let Some(what) = news {
                if what != desk::FETCHED {
                    log(&app, &format!("phone: {what}"));
                }
                let _ = app.emit(NEWS, ());
                // The last one may have left.
                settle(&app);
            }
            reply
        });
    });
    Ok(stop)
}

/// The networks people have at home or at work, and the hotspot of a phone. Never the open internet.
fn near(who: IpAddr) -> bool {
    match who {
        IpAddr::V4(v4) => v4.is_private() || v4.is_link_local() || v4.is_loopback(),
        IpAddr::V6(_) => false,
    }
}

fn serve(
    door: &TcpListener,
    tls: &Arc<ServerConfig>,
    stop: &AtomicBool,
    answer: impl Fn(http::Request) -> http::Reply + Clone + Send + 'static,
) {
    let busy = Arc::new(AtomicUsize::new(0));
    for came in door.incoming() {
        if stop.load(Ordering::SeqCst) {
            return;
        }
        let Ok(socket) = came else {
            // Such as too many open files. Without a pause this would spin.
            thread::sleep(Duration::from_millis(100));
            continue;
        };
        let far = !socket.peer_addr().is_ok_and(|p: SocketAddr| near(p.ip()));
        if far || busy.load(Ordering::SeqCst) >= MOST {
            continue;
        }
        busy.fetch_add(1, Ordering::SeqCst);
        let (tls, busy, answer) = (tls.clone(), busy.clone(), answer.clone());
        thread::spawn(move || {
            let _ = talk(socket, tls, answer);
            busy.fetch_sub(1, Ordering::SeqCst);
        });
    }
}

fn talk(
    socket: TcpStream,
    tls: Arc<ServerConfig>,
    answer: impl Fn(http::Request) -> http::Reply,
) -> std::io::Result<()> {
    socket.set_read_timeout(Some(PATIENCE))?;
    socket.set_write_timeout(Some(PATIENCE))?;
    let line = ServerConnection::new(tls).map_err(std::io::Error::other)?;
    let mut line = StreamOwned::new(line, socket);
    let reply = match http::read(&mut line) {
        Ok(request) => answer(request),
        Err(http::Bad::Gone) => return Ok(()),
        Err(http::Bad::Said(status)) => http::Reply::status(status),
    };
    http::write(&mut line, &reply)?;
    line.conn.send_close_notify();
    line.conn.complete_io(&mut line.sock).map(|_| ())
}

#[cfg(test)]
mod tests;
