use super::*;
use rustls::{
    ClientConfig, ClientConnection, RootCertStore,
    pki_types::{CertificateDer, ServerName, pem::PemObject},
};
use serde_json::{Value, json};
use std::io::{Read, Write};

const NAME: &str = "studio.local";

fn folder(what: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("sift-phone-{what}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
}

/// A Mac that allows all of acme but acme/secret, on a port of its own.
struct Mac {
    store: Arc<Store>,
    phones: Arc<Phones>,
    at: SocketAddr,
    /// Its settings cannot be read.
    lost: Arc<AtomicBool>,
    dir: PathBuf,
}
impl Mac {
    fn new(what: &str) -> Self {
        let dir = folder(what);
        cert::make(&dir, NAME).unwrap();
        let door = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let mac = Self {
            store: Arc::new(Store::memory()),
            phones: Arc::default(),
            at: door.local_addr().unwrap(),
            lost: Arc::default(),
            dir,
        };
        let tls = cert::server(&mac.dir).unwrap();
        let (store, phones, lost) = (mac.store.clone(), mac.phones.clone(), mac.lost.clone());
        thread::spawn(move || {
            serve(&door, &tls, &AtomicBool::new(false), move |r| {
                let page = |path: &str| {
                    Some(Page {
                        body: path.into(),
                        kind: "text/plain".into(),
                    })
                };
                Desk {
                    store: &store,
                    phones: &phones,
                    has: &|pr| {
                        let known = !lost.load(Ordering::SeqCst);
                        known.then_some(pr.owner == "acme" && pr.repo != "secret")
                    },
                    page: &page,
                }
                .answer(&r)
                .0
            });
        });
        mac
    }

    /// As a phone that trusts only the file it was sent.
    fn ask(&self, name: &str, text: &str) -> Result<String, String> {
        let mut roots = RootCertStore::empty();
        let own = CertificateDer::from_pem_file(cert::for_phone(&self.dir)).unwrap();
        roots.add(own).unwrap();
        let client = ClientConfig::builder_with_provider(engine())
            .with_safe_default_protocol_versions()
            .unwrap()
            .with_root_certificates(roots)
            .with_no_client_auth();
        let to = ServerName::try_from(name.to_string()).unwrap();
        let line = ClientConnection::new(Arc::new(client), to).unwrap();
        let mut line = StreamOwned::new(line, TcpStream::connect(self.at).unwrap());
        line.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
        let mut said = String::new();
        line.read_to_string(&mut said).map_err(|e| e.to_string())?;
        Ok(said)
    }

    fn send(&self, method: &str, path: &str, key: &str, body: &Value) -> (u16, Value) {
        let body = body.to_string();
        let said = self
            .ask(
                NAME,
                &format!(
                    "{method} {path} HTTP/1.1\r\nhost: {NAME}\r\nauthorization: Bearer {key}\r\ncontent-length: {}\r\n\r\n{body}",
                    body.len()
                ),
            )
            .unwrap();
        let (head, body) = said.split_once("\r\n\r\n").unwrap();
        let status = head.split(' ').nth(1).unwrap().parse().unwrap();
        (status, serde_json::from_str(body).unwrap_or(Value::Null))
    }

    fn code(&self) -> String {
        let code = Code::new().unwrap();
        let digits = code.digits.clone();
        *self.phones.code.lock().unwrap() = Some(code);
        digits
    }

    fn pair(&self) -> String {
        let code = json!({ "code": self.code(), "name": "iPhone" });
        let (status, said) = self.send("POST", "/pair", "", &code);
        assert_eq!(status, 200);
        said["key"].as_str().unwrap().into()
    }
}
impl Drop for Mac {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

fn answer(id: &str, pr: &str, say: &str) -> Value {
    json!({ "id": id, "pr": pr, "commit": "abc123", "question": "q1", "say": say, "text": "" })
}

#[test]
fn a_phone_pairs_fetches_the_queue_and_hands_in_answers_once() {
    let mac = Mac::new("whole");
    let key = mac.pair();
    assert_eq!(mac.send("GET", "/bag", &key, &json!({})).0, 503);
    *mac.phones.bag.lock().unwrap() = Some(r#"{"prs":[]}"#.into());
    assert_eq!(
        mac.send("GET", "/bag", &key, &json!({})),
        (200, json!({ "prs": [] }))
    );
    assert!(mac.store.phones().unwrap()[0].seen.is_some());

    let five: Vec<Value> = (0..5)
        .map(|i| answer(&format!("a{i}"), "acme/web#12", "fine"))
        .collect();
    let handed = json!({ "answers": five });
    // The reply got lost, so the phone hands them in again.
    for _ in 0..2 {
        assert_eq!(mac.send("POST", "/answers", &key, &handed).0, 200);
        assert_eq!(mac.store.new_answers().unwrap().len(), 5);
    }
    let ids: Vec<String> = (0..5).map(|i| format!("a{i}")).collect();
    mac.store.took_answers(&ids).unwrap();
    assert_eq!(mac.send("POST", "/answers", &key, &handed).0, 200);
    assert_eq!(mac.store.new_answers().unwrap(), []);
}

#[test]
fn a_repository_taken_off_the_list_leaves_the_phone_at_once() {
    let mac = Mac::new("off");
    let key = mac.pair();
    let pr =
        |repo: &str| json!({ "pr": { "owner": "acme", "repo": repo, "number": 1 }, "title": repo });
    let bag =
        json!({ "at": 1, "prs": [pr("web"), pr("secret")], "more": 0, "read": [pr("secret")] });
    *mac.phones.bag.lock().unwrap() = Some(bag.to_string());
    let (status, got) = mac.send("GET", "/bag", &key, &json!({}));
    assert_eq!(status, 200);
    assert_eq!(
        got,
        json!({ "at": 1, "prs": [pr("web")], "more": 0, "read": [] })
    );
    let answers = json!({ "answers": [answer("a", "acme/secret#1", "fine")] });
    mac.send("POST", "/answers", &key, &answers);
    assert_eq!(mac.store.new_answers().unwrap(), []);
    assert_eq!(
        mac.send("POST", "/yes", &key, &yes("b", "acme/secret#1")).0,
        409
    );
    // Nothing is shown while nobody can say what is allowed.
    mac.lost.store(true, Ordering::SeqCst);
    assert_eq!(mac.send("GET", "/bag", &key, &json!({})).0, 503);
}

#[test]
fn a_code_pairs_one_phone_and_dies_after_five_wrong_tries() {
    let mac = Mac::new("code");
    let try_with = |code: &str| {
        mac.send("POST", "/pair", "", &json!({ "code": code, "name": "x" }))
            .0
    };
    assert_eq!(try_with("12345678"), 410);
    let code = mac.code();
    assert_eq!(try_with(&code), 200);
    assert_eq!(try_with(&code), 410);
    let code = mac.code();
    for _ in 0..5 {
        assert_eq!(try_with("wrong"), 403);
    }
    assert_eq!(try_with(&code), 410);
    assert_eq!(mac.store.phones().unwrap().len(), 1);
}

#[test]
fn a_code_ends_after_ten_minutes() {
    let mut code = Code::new().unwrap();
    assert!(code.holds() && code.digits.len() == 8);
    code.until = std::time::SystemTime::now();
    assert!(!code.holds());
}

#[test]
fn without_a_key_or_after_unpairing_there_is_nothing() {
    let mac = Mac::new("key");
    *mac.phones.bag.lock().unwrap() = Some("{}".into());
    let answers = json!({ "answers": [answer("a", "acme/web#1", "fine")] });
    let refused = |key: &str| {
        assert_eq!(mac.send("GET", "/bag", key, &json!({})).0, 401);
        assert_eq!(mac.send("POST", "/answers", key, &answers).0, 401);
    };
    refused("");
    let key = mac.pair();
    assert_eq!(mac.send("GET", "/bag", &key, &json!({})).0, 200);
    let id = mac.store.phones().unwrap()[0].id;
    mac.store.unpair_phone(id).unwrap();
    assert!(mac.store.phones().unwrap().is_empty() && mac.store.expects_phones());
    refused(&key);
    // It heard that it must delete its copy, so nobody is expected any more.
    assert!(!mac.store.expects_phones());
    assert_eq!(mac.store.new_answers().unwrap(), []);
}

/// The rule that nobody but you decides: an answer has no word for approving, commenting or merging.
#[test]
fn a_phone_can_only_answer_questions_and_only_for_what_you_allow() {
    let mac = Mac::new("only");
    let key = mac.pair();
    for say in ["approve", "comment", "merge", "Fine"] {
        let one = json!({ "answers": [answer("a", "acme/web#1", say)] });
        assert_eq!(mac.send("POST", "/answers", &key, &one).0, 400, "{say}");
    }
    let mut more = answer("a", "acme/web#1", "fine");
    more["verdict"] = "APPROVE".into();
    let more = json!({ "answers": [more] });
    assert_eq!(mac.send("POST", "/answers", &key, &more).0, 400);
    let others = ["globex/web#1", "acme/web", "acme/../1", "acme/web#0", ""];
    let others: Vec<Value> = others.iter().map(|pr| answer("a", pr, "fine")).collect();
    mac.send("POST", "/answers", &key, &json!({ "answers": others }));
    assert_eq!(mac.store.new_answers().unwrap(), []);
    for path in ["/review", "/approve", "/yes", "/settings", "/../sift.db"] {
        assert!(
            mac.send("POST", path, &key, &json!({})).0 >= 400
                && mac.send("GET", path, &key, &json!({})).0 >= 400,
            "{path}"
        );
    }
}

#[test]
fn while_the_settings_cannot_be_read_the_phone_keeps_its_answers() {
    let mac = Mac::new("lost");
    let key = mac.pair();
    let one = json!({ "answers": [answer("a", "acme/web#1", "fine")] });
    mac.lost.store(true, Ordering::SeqCst);
    assert_eq!(mac.send("POST", "/answers", &key, &one).0, 503);
    mac.lost.store(false, Ordering::SeqCst);
    assert_eq!(mac.send("POST", "/answers", &key, &one).0, 200);
    assert_eq!(mac.store.new_answers().unwrap().len(), 1);
}

#[test]
fn the_certificate_speaks_for_this_mac_only() {
    let mac = Mac::new("name");
    let page = mac.ask(NAME, "GET / HTTP/1.1\r\n\r\n").unwrap();
    assert!(page.ends_with("index.html") && page.contains("default-src 'none'"));
    assert!(mac.ask("example.com", "GET / HTTP/1.1\r\n\r\n").is_err());
    assert!(cert::fits(&mac.dir, NAME) && !cert::fits(&mac.dir, "other.local"));
    // The key that signed it is nowhere: the only one on disk is the server's.
    let keys = std::fs::read_dir(&mac.dir)
        .unwrap()
        .filter(|f| {
            let text = std::fs::read_to_string(f.as_ref().unwrap().path()).unwrap();
            text.contains("PRIVATE KEY")
        })
        .count();
    assert_eq!(keys, 1);
}

#[test]
fn too_much_is_refused() {
    let mac = Mac::new("much");
    let status = |text: String| {
        let said = mac.ask(NAME, &text).unwrap();
        said.split(' ').nth(1).unwrap().to_string()
    };
    let sized = |n: usize| format!("POST /pair HTTP/1.1\r\ncontent-length: {n}\r\n\r\n");
    assert_eq!(status(sized(9_000_000)), "413");
    let chunked = "POST /pair HTTP/1.1\r\ntransfer-encoding: chunked\r\n\r\n";
    assert_eq!(status(chunked.into()), "411");
}

#[test]
fn only_the_network_you_are_on_gets_in() {
    for (who, is) in [
        ("192.168.1.20", true),
        ("172.20.10.2", true),
        ("10.0.0.7", true),
        ("127.0.0.1", true),
        ("8.8.8.8", false),
        ("::1", false),
    ] {
        assert_eq!(near(who.parse().unwrap()), is, "{who}");
    }
}

/// What the window packs for a PR you have read.
fn read(number: u64, risk: &str, checks: &str, stays: Option<&str>) -> ReadPr {
    let pr = json!({ "owner": "acme", "repo": "web", "number": number });
    let read =
        json!({ "pr": pr, "commit": "abc123", "risk": risk, "checks": checks, "stays": stays });
    serde_json::from_value(read).unwrap()
}
fn yes(id: &str, pr: &str) -> Value {
    json!({ "id": id, "pr": pr, "commit": "abc123" })
}

#[test]
fn a_yes_counts_only_for_what_the_mac_offers_and_never_for_a_high_risk() {
    let mac = Mac::new("yes");
    let key = mac.pair();
    let say = |body: &Value| mac.send("POST", "/yes", &key, body).0;
    let took = || mac.phones.offers.lock().unwrap().take();
    assert_eq!(say(&yes("a", "acme/web#1")), 409);
    mac.phones.offers.lock().unwrap().renew(&[
        read(1, "low", "passing", None),
        read(2, "high", "passing", None),
        read(3, "medium", "running", None),
        read(4, "low", "passing", Some("It changes a line you guard.")),
        read(5, "unknown", "passing", None),
    ]);
    for (i, pr) in ["#2", "#3", "#4", "#5", "#6"].iter().enumerate() {
        assert_eq!(
            say(&yes(&format!("n{i}"), &format!("acme/web{pr}"))),
            409,
            "{pr}"
        );
    }
    let mut older = yes("b", "acme/web#1");
    older["commit"] = "def456".into();
    assert_eq!(say(&older), 409);
    assert_eq!(say(&yes("c", "globex/web#1")), 409);
    let mut more = yes("d", "acme/web#1");
    more["merge"] = true.into();
    assert_eq!(say(&more), 400);
    assert_eq!(
        mac.send("POST", "/yes", "wrong", &yes("e", "acme/web#1")).0,
        401
    );
    assert_eq!(took(), []);

    assert_eq!(say(&yes("f", "acme/web#1")), 200);
    assert_eq!(took().len(), 1);
}

#[test]
fn a_yes_that_comes_twice_counts_once_also_when_you_undid_it() {
    let mac = Mac::new("twice");
    let key = mac.pair();
    let offer = || {
        let one = [read(1, "low", "passing", None)];
        mac.phones.offers.lock().unwrap().renew(&one);
    };
    offer();
    let send = || mac.send("POST", "/yes", &key, &yes("a", "acme/web#1")).0;
    assert_eq!((send(), send()), (200, 200));
    assert_eq!(mac.phones.offers.lock().unwrap().take().len(), 1);
    // Undone on the Mac, so it is offered again. The old yes must not count for that.
    offer();
    assert_eq!(send(), 200);
    assert_eq!(mac.phones.offers.lock().unwrap().take(), []);
}

#[test]
fn the_print_is_that_of_the_certificate_and_of_no_other() {
    let (one, two) = (Mac::new("print"), Mac::new("print2"));
    let print = cert::print(&one.dir).unwrap();
    assert_eq!(print.len(), 43);
    assert_ne!(Some(print), cert::print(&two.dir));
    assert_eq!(cert::print(&folder("none")), None);
}
