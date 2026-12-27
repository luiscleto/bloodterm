#!/bin/sh
# Builds web/. Needs blood 0.0.25, wasm-ld (package lld), and `npm ci` for wasm-opt and esbuild.
set -e
cd "$(dirname "$0")"
command -v wasm-ld >/dev/null || { echo "build.sh: wasm-ld is missing; install lld" >&2; exit 1; }
[ -x node_modules/.bin/wasm-opt ] || { echo "build.sh: wasm-opt is missing; run npm ci" >&2; exit 1; }
blood check
# -Oz is 39% smaller than -O3 and measured no slower.
blood build exports --cdylib --opt z --lto full --target wasm32-unknown-unknown -o node_modules/bloodterm.wasm
# The features are those that Blood builds with, so no other browser versions are asked for.
node_modules/.bin/wasm-opt -Oz node_modules/bloodterm.wasm -o web/bloodterm.wasm --enable-simd --enable-bulk-memory --enable-sign-ext \
  --enable-nontrapping-float-to-int --enable-mutable-globals --enable-multivalue --enable-reference-types
node build.mjs
ls -l web/bloodterm.wasm web/terminal.js
