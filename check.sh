#!/bin/bash
# Every check, for CI, deploy.sh and local use. Dependencies must already be installed.
# Runs them all and fails at the end, so one run shows every problem.
cd "$(dirname "$0")" || exit 1
failed=0
run() { echo "== $*"; "$@" || failed=1; }

PYTHON=python; [ -x backend/venv/bin/python ] && PYTHON=venv/bin/python
for suite in engine tax loan ledger reports parity; do run env -C backend "$PYTHON" -m "tests.test_$suite"; done
run env -C frontend npx tsc --noEmit
run env -C frontend npm run --silent lint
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
exit $failed
