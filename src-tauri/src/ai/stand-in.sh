#!/bin/sh
# Stands in for an AI program in the tests. It writes down how it was started, beside the link it was started by, and
# gives the answer that lies there.
here=$(dirname "$0")
n=$(($(ls "$here" | grep -c '^args') + 1))
printf '%s\0' "$@" >"$here/args.$n"
pwd -P >"$here/folder.$n"
ls -A >"$here/seen.$n"
cat >"$here/question.$n"
{
  env | grep '^G[A-Z]*_'
  for a in "$@" "$GEMINI_CLI_SYSTEM_SETTINGS_PATH"; do [ ! -f "$a" ] || cat "$a"; done
} >"$here/more.$n"
cat "$here/answer"
