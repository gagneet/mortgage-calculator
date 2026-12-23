#!/bin/bash
# Install, check, build and restart the calculator. Restart both services together:
# the page and the API change in step.
set -euo pipefail
cd "$(dirname "$0")"

(cd backend && venv/bin/pip install -q -r requirements.txt && venv/bin/python test_engine.py)
(cd frontend && npm ci && npm audit --audit-level=high && npm run build)

sudo systemctl restart property-backend property-frontend
sleep 5
curl -fsS http://localhost:8001/health && echo
curl -fsS -o /dev/null http://localhost:3010/ && curl -fsS -o /dev/null http://localhost:3010/api/property/options
echo "Deployed."
