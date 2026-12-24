#!/bin/sh
# Installs the newest Sift in ~/Applications, or updates it. Everything is inside functions, so a download
# that stops halfway runs nothing.
set -eu

repo=XiangLun0713/sift-apps
from="https://github.com/$repo/releases/latest/download"
folder="$HOME/Applications"

fail() { printf 'Sift was not installed: %s\n' "$1" >&2; exit 1; }

main() {
  [ "$(uname)" = Darwin ] || fail 'it runs only on a Mac'
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || fail 'it needs macOS 14 or later'
  pgrep -f "$folder/Sift.app/Contents/MacOS/sift" >/dev/null && fail 'quit Sift first'

  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  printf 'Downloading Sift\n'
  curl -fsSL "$from/Sift.app.tar.gz" -o "$work/Sift.app.tar.gz" || fail 'the download failed'
  curl -fsSL "$from/SHA256SUMS" -o "$work/SHA256SUMS" || fail 'the download failed'
  (cd "$work" && grep ' Sift.app.tar.gz$' SHA256SUMS | shasum -a 256 -c - >/dev/null) || fail 'the download does not match its checksum'
  tar -xzf "$work/Sift.app.tar.gz" -C "$work"
  codesign --verify --deep --strict "$work/Sift.app" || fail 'the app is damaged'

  mkdir -p "$folder"
  rm -rf "$folder/Sift.app"
  mv "$work/Sift.app" "$folder/Sift.app"
  printf 'Installed %s\n' "$folder/Sift.app"
  open "$folder/Sift.app"
}

main
