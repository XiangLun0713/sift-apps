//! The certificate a phone trusts, so that it knows it talks to this Mac and nobody can listen in.
//!
//! A phone that trusts a certificate authority believes everything it signs. So this one may only speak for this Mac's
//! name, signs a single certificate, and then its key is thrown away: nobody can sign a second one, not even Sift.

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use rcgen::{
    BasicConstraints, CertificateParams, DnType, ExtendedKeyUsagePurpose, GeneralSubtree, IsCa,
    Issuer, KeyPair, KeyUsagePurpose, NameConstraints, date_time_ymd,
};
use rustls::{
    ServerConfig,
    pki_types::{CertificateDer, PrivateKeyDer, pem::PemObject},
};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Write,
    os::unix::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

const DAY: u64 = 86_400;
/// Phones by Apple refuse a certificate that lasts longer than 825 days.
const LASTS: u64 = 800;
/// Made again this long before it ends, so that it never ends on the way home.
const SPARE: u64 = 30;

/// What the phone gets. There is nothing secret in it.
pub fn for_phone(dir: &Path) -> PathBuf {
    dir.join("Sift certificate.crt")
}
/// The name and the last day, in seconds.
fn label(dir: &Path) -> PathBuf {
    dir.join("name")
}
fn chain(dir: &Path) -> PathBuf {
    dir.join("server.pem")
}
fn key(dir: &Path) -> PathBuf {
    dir.join("server.key")
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

/// Whether there is a certificate for this name that lasts a while.
pub fn fits(dir: &Path, name: &str) -> bool {
    let Ok(text) = fs::read_to_string(label(dir)) else {
        return false;
    };
    let mut parts = text.split(' ');
    let same = parts.next() == Some(name);
    let until: u64 = parts.next().and_then(|n| n.parse().ok()).unwrap_or(0);
    same && until > now() + SPARE * DAY && chain(dir).exists() && key(dir).exists()
}

/// Only your own account can read it.
fn write(file: &Path, text: &str) -> Result<(), String> {
    let _ = fs::remove_file(file);
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(file)
        .and_then(|mut f| f.write_all(text.as_bytes()))
        .map_err(|e| e.to_string())
}

pub fn make(dir: &Path, name: &str) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    // Until the new one is complete, there is none.
    let _ = fs::remove_file(label(dir));
    let until = now() + LASTS * DAY;
    let (authority, server, secret) = sign(name, until).map_err(|e| e.to_string())?;
    write(&key(dir), &secret)?;
    write(&chain(dir), &format!("{server}{authority}"))?;
    write(&for_phone(dir), &authority)?;
    write(&label(dir), &format!("{name} {until}"))
}

fn sign(name: &str, until: u64) -> Result<(String, String, String), rcgen::Error> {
    let at = |seconds: u64| date_time_ymd(1970, 1, 1) + Duration::from_secs(seconds);
    // A phone's clock may run a little behind.
    let (from, until) = (at(now().saturating_sub(DAY)), at(until));

    let mut authority = CertificateParams::default();
    authority.not_before = from;
    authority.not_after = until;
    authority.is_ca = IsCa::Ca(BasicConstraints::Constrained(0));
    authority.key_usages = vec![KeyUsagePurpose::KeyCertSign];
    authority.name_constraints = Some(NameConstraints {
        permitted_subtrees: vec![GeneralSubtree::DnsName(name.into())],
        excluded_subtrees: vec![],
    });
    let who = &mut authority.distinguished_name;
    who.push(DnType::CommonName, format!("Sift on {name}"));

    let mut server = CertificateParams::new(vec![name.to_string()])?;
    server.not_before = from;
    server.not_after = until;
    server.key_usages = vec![KeyUsagePurpose::DigitalSignature];
    server.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];
    server.use_authority_key_identifier_extension = true;
    server.distinguished_name.push(DnType::CommonName, name);

    let (authority_key, server_key) = (KeyPair::generate()?, KeyPair::generate()?);
    let own = authority.self_signed(&authority_key)?;
    let signed = server.signed_by(&server_key, &Issuer::new(authority, authority_key))?;
    Ok((own.pem(), signed.pem(), server_key.serialize_pem()))
}

/// The SHA-256 of the certificate for the phone. Someone who scans it from this screen needs nothing else to be sure.
pub fn print(dir: &Path) -> Option<String> {
    let own = CertificateDer::from_pem_file(for_phone(dir)).ok()?;
    Some(URL_SAFE_NO_PAD.encode(Sha256::digest(&own)))
}

pub fn server(dir: &Path) -> Result<Arc<ServerConfig>, String> {
    let missing = "There is no certificate for the phone yet";
    let chain: Vec<CertificateDer<'static>> = CertificateDer::pem_file_iter(chain(dir))
        .and_then(Iterator::collect)
        .map_err(|_| missing)?;
    let key = PrivateKeyDer::from_pem_file(key(dir)).map_err(|_| missing)?;
    ServerConfig::builder_with_provider(super::engine())
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .with_no_client_auth()
        .with_single_cert(chain, key)
        .map(Arc::new)
        .map_err(|e| e.to_string())
}
