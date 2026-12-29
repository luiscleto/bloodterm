#!/bin/sh
# Builds web/. Needs blood 0.0.26, wasm-ld (package lld), and `npm ci` for wasm-opt and esbuild.
set -e
cd "$(dirname "$0")"
command -v wasm-ld >/dev/null || { echo "build.sh: wasm-ld is missing; install lld" >&2; exit 1; }
[ -x node_modules/.bin/wasm-opt ] || { echo "build.sh: wasm-opt is missing; run npm ci" >&2; exit 1; }
blood check
# -Oz is 39% smaller than -O3 and measured no slower.
blood build exports --cdylib --opt z --lto full --target wasm32-unknown-unknown -o node_modules/bloodterm.wasm
# The features are those that Blood builds with, so no other browser versions are asked for.
FEATURES='--enable-simd --enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals --enable-multivalue --enable-reference-types'
node_modules/.bin/wasm-opt -Oz node_modules/bloodterm.wasm -o web/bloodterm.wasm $FEATURES
# Loaded only by who searches with a pattern, and then speed counts: up to twice as fast as with z, for 50 KB.
# Clang 23.1.0 to 23.1.6 can compile loops wrongly at -O3 when it vectorizes them, so it is told not to.
# Blood's warning about it stays. The core isn't affected: it comes out the same either way.
mkdir -p node_modules/.clang
printf '#!/bin/sh\nexec "%s" -fno-vectorize "$@"\n' "$(command -v "${BLOOD_CC:-clang}")" > node_modules/.clang/clang
chmod +x node_modules/.clang/clang
BLOOD_CC="$PWD/node_modules/.clang/clang" blood build pattern --cdylib --opt 3 --lto full --target wasm32-unknown-unknown -o node_modules/pattern.wasm
node_modules/.bin/wasm-opt -O3 node_modules/pattern.wasm -o web/pattern.wasm $FEATURES
node build.mjs
ls -l web/bloodterm.wasm web/pattern.wasm web/terminal.js
