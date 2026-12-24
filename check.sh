#!/bin/bash
# Every check, for CI, deploy.sh and local use. Dependencies must already be installed.
# Runs them all, four at a time, and fails at the end, so one run shows every problem.
cd "$(dirname "$0")" || exit 1
logs=$(mktemp -d); trap 'rm -rf "$logs"' EXIT
count=0
run() {
  while [ "$(jobs -rp | wc -l)" -ge 4 ]; do wait -n; done
  count=$((count + 1))
  local log; log=$logs/$(printf %02d "$count")
  { echo "== $*"; "$@" || echo "$*" >>"$logs/failed"; } >"$log" 2>&1 &
}

PYTHON=python; [ -x backend/venv/bin/python ] && PYTHON=venv/bin/python
for suite in engine tax loan ledger reports parity real_life; do run env -C backend "$PYTHON" -m "tests.test_$suite"; done
run env -C frontend npx tsc --noEmit
run env -C frontend npm run --silent lint
run env -C frontend npm test
run env -C frontend npm audit --audit-level=high

if command -v repolens >/dev/null; then
  run repolens report --check
  run repolens docs coverage --check
  run repolens owners --check
  run repolens featuretrace audit --check
  run repolens featuretrace map --check
  run repolens lens --check
else
  echo "== repolens isn't installed: code guideline checks SKIPPED"
fi
wait
cat "$logs"/[0-9]*
[ ! -s "$logs/failed" ] || { echo "FAILED:"; cat "$logs/failed"; exit 1; }
