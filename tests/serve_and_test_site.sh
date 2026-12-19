#!/bin/sh
# Serves the website locally and runs the browser test (needs python3 + playwright + Chrome).
cd "$(dirname "$0")/../docs" && python3 -m http.server 8765 >/dev/null 2>&1 &
PID=$!
sleep 1
python3 "$(dirname "$0")/test_site.py"
kill $PID
