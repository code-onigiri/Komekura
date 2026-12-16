#!/bin/sh
set -eu
cd "$(dirname "$0")"
for f in CA/*.js; do node --check "$f"; done
node tests/worker.cjs
python3 tests/archive.py
python3 tests/panel.py
