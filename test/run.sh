#!/bin/sh
# Runs a browser test with a server of its own: test/run.sh touch.mjs gpu
cd "$(dirname "$0")/.."
# Below the ports that the system gives to outgoing connections.
port=$((20000 + $$ % 12000))
node demo/serve.mjs $port >/dev/null & server=$!; trap 'kill $server 2>/dev/null' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do
  kill -0 $server 2>/dev/null || { echo "BAD no server on port $port"; exit 1; }
  curl -so /dev/null "http://127.0.0.1:$port/demo/" && break; sleep 0.2
done
t=$1; shift; node "test/$t" "http://127.0.0.1:$port/demo/" "$@"
