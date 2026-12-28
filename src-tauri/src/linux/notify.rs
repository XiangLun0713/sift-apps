use crate::pr::PrRef;

pub fn setup(_: impl Fn(PrRef, Option<Result<(), String>>) + Send + Sync + 'static) {}
pub fn permission() -> &'static str {
    "not on a Mac"
}
pub fn show(_: &PrRef, _: &str, _: &str, _: &str) -> Result<(), String> {
    Err("alerts need a Mac".into())
}
