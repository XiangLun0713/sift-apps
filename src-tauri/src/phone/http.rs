//! Just enough HTTP for one page and three requests: one request for each connection, and small ones only.

use std::io::{BufRead, BufReader, Read, Write};

const HEAD: u64 = 16 * 1024;
/// More answers than anyone gives on a journey.
const BODY: usize = 1024 * 1024;

pub struct Request {
    pub method: String,
    pub path: String,
    /// What the phone got when it was paired.
    pub key: Option<String>,
    pub body: Vec<u8>,
}

pub enum Bad {
    /// Nobody is there any more.
    Gone,
    Said(u16),
}

pub struct Reply {
    pub status: u16,
    pub kind: String,
    pub body: Vec<u8>,
}
impl Reply {
    pub fn status(status: u16) -> Self {
        Self::json(status, "{}".into())
    }
    pub fn json(status: u16, body: String) -> Self {
        Self {
            status,
            kind: "application/json".into(),
            body: body.into_bytes(),
        }
    }
}

pub fn read(from: &mut impl Read) -> Result<Request, Bad> {
    let mut from = BufReader::new(from);
    let mut head = Vec::new();
    let mut limited = (&mut from).take(HEAD);
    loop {
        let mut line = String::new();
        match limited.read_line(&mut line) {
            Ok(0) if limited.limit() == 0 => return Err(Bad::Said(431)),
            Ok(0) | Err(_) => return Err(Bad::Gone),
            Ok(_) if line == "\r\n" || line == "\n" => break,
            Ok(_) => head.push(line.trim_end().to_string()),
        }
    }
    let mut first = head.first().map_or("", |l| l.as_str()).split(' ');
    let (Some(method), Some(path)) = (first.next(), first.next()) else {
        return Err(Bad::Said(400));
    };
    let header = |name: &str| {
        head.iter().skip(1).find_map(|l| {
            let (n, v) = l.split_once(':')?;
            n.eq_ignore_ascii_case(name).then(|| v.trim())
        })
    };
    if header("transfer-encoding").is_some() {
        return Err(Bad::Said(411));
    }
    let size: usize = match header("content-length").map(str::parse) {
        None => 0,
        Some(Ok(n)) if n <= BODY => n,
        Some(Ok(_)) => return Err(Bad::Said(413)),
        Some(Err(_)) => return Err(Bad::Said(400)),
    };
    let request = Request {
        method: method.into(),
        path: path.split(['?', '#']).next().unwrap_or("/").into(),
        key: header("authorization")
            .and_then(|v| v.strip_prefix("Bearer "))
            .map(Into::into),
        body: Vec::new(),
    };
    let mut body = vec![0; size];
    from.read_exact(&mut body).map_err(|_| Bad::Gone)?;
    Ok(Request { body, ..request })
}

/// The page may load and ask nothing but this Mac, and no other page may show it in a frame.
const POLICY: &str = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

pub fn write(to: &mut impl Write, reply: &Reply) -> std::io::Result<()> {
    let word = if reply.status < 400 { "OK" } else { "No" };
    write!(
        to,
        "HTTP/1.1 {} {word}\r\ncontent-type: {}\r\ncontent-length: {}\r\ncontent-security-policy: {POLICY}\r\ncache-control: no-store\r\nx-content-type-options: nosniff\r\nreferrer-policy: no-referrer\r\nconnection: close\r\n\r\n",
        reply.status,
        reply.kind,
        reply.body.len()
    )?;
    to.write_all(&reply.body)?;
    to.flush()
}
