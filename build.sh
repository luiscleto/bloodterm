#!/bin/sh
# Builds web/bloodterm.wasm. Needs blood 0.0.23 and wasm-ld (package lld).
set -e
cd "$(dirname "$0")"
command -v wasm-ld >/dev/null || { echo "build.sh: wasm-ld is missing; install lld" >&2; exit 1; }
blood check
# -Oz is 39% smaller than -O3 and measured no slower.
blood build exports --cdylib --opt z --lto full --target wasm32-unknown-unknown -o web/bloodterm.wasm
ls -l web/bloodterm.wasm
