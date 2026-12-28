use super::At;
use tauri::{AppHandle, Result};

pub fn open(_: &AppHandle) -> Result<()> {
    Ok(())
}
pub fn place(_: &AppHandle, _: Option<At>) -> Result<()> {
    Ok(())
}
pub fn has_keys(_: &AppHandle) -> Result<bool> {
    Ok(false)
}
pub fn give_keys(_: &AppHandle, _: &'static str) -> Result<()> {
    Ok(())
}
pub fn close(_: &AppHandle) -> Result<()> {
    Ok(())
}
