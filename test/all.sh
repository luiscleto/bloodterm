#!/bin/sh
# Runs every check, one browser at a time, and says which failed: test/all.sh
cd "$(dirname "$0")/.."; bad=
blood test term || bad="$bad core"
for draw in gpu rows none; do
  for t in api harm features style touch play desk; do
    # A browser without WebGPU: only fingers are tested there.
    if [ $draw = none ] && [ $t != touch ]; then continue; fi
    echo "== $t $draw"
    if [ $t = desk ]; then node test/desk.mjs $draw; else test/run.sh $t.mjs $draw; fi > "${TMPDIR:-/tmp}/bloodterm-test.$$" 2>&1 || bad="$bad $t-$draw"
    grep -v '^ok' "${TMPDIR:-/tmp}/bloodterm-test.$$"
  done
done
rm -f "${TMPDIR:-/tmp}/bloodterm-test.$$"
[ -z "$bad" ] && echo "all right" || { echo "failed:$bad"; exit 1; }
