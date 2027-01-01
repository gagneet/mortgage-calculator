#!/bin/bash
# Install, check, build and restart the calculator. Restart both services together:
# the page and the API change in step. First-time setup is in README.md.
set -euo pipefail
cd "$(dirname "$0")"

[ -x backend/venv/bin/python ] || python3 -m venv backend/venv
backend/venv/bin/pip install -q -r backend/requirements.txt
(cd frontend && npm ci)
./check.sh
(cd frontend && npm run build)

if [ "$(uname)" = Darwin ]; then  # launchd; the service files are in /Library/LaunchDaemons
  for service in backend frontend; do sudo launchctl kickstart -k "system/com.gagneet.property-$service"; done
else
  sudo systemctl restart property-backend property-frontend
fi
sleep 5
curl -fsS http://127.0.0.1:8001/health && echo
curl -fsS -o /dev/null http://localhost:3010/
curl -fsS -o /dev/null http://localhost:3010/api/property/options
echo "Deployed $(git rev-parse --short HEAD)."
