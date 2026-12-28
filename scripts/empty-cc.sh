#!/bin/sh
# Stands in for a C compiler and for `ar` when Clippy reads the Mac code on Linux. Clippy links nothing, so the files
# it asks for may be empty.
next=
for a in "$@"; do
  if [ -n "$next" ]; then : > "$a"; next=; fi
  case "$a" in -o) next=1 ;; *.a) : > "$a" ;; esac
done
