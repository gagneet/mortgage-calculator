# Property investment calculator

What an Australian investment property costs or pays you each week. It covers the loan, strata, council rates, water
and sewerage, land tax, insurance and upkeep for a house, townhouse, villa, apartment or unit, then projects cash flow
and equity over the loan term.

- `backend/`: FastAPI and numpy-financial. Every amount is an integer number of cents.
- `frontend/`: Next.js, Tailwind CSS and Recharts. Dollars exist only on screen.

## Run it locally

You need Python 3.14 and Node 24.

```bash
git clone https://github.com/gagneet/mortgage-calculator.git && cd mortgage-calculator
python3 -m venv backend/venv && backend/venv/bin/pip install -r backend/requirements.txt
(cd frontend && npm ci)

(cd backend && venv/bin/uvicorn app.main:app --reload --port 8000) &
(cd frontend && npm run dev)       # http://localhost:3000
```

`./check.sh` runs every check.

## Use the API

`GET /api/property/options` lists dwelling types, typical costs and states. `POST /api/property/analyse` does the work.
Interactive documentation is at `/docs` on the backend.

```bash
curl -X POST http://localhost:8000/api/property/analyse -H 'Content-Type: application/json' -d '{
  "property": {"dwelling": "apartment", "state": "ACT", "price_cents": 57490000},
  "loan": {"amount_cents": 46000000, "annual_rate": 0.065, "term_months": 360},
  "income": {"weekly_rent_cents": 55000}
}'
```

## Serve it

Two systemd services, with nginx in front. Replace `USER` and `/path/to/checkout`.

`/etc/systemd/system/property-backend.service`

```ini
[Unit]
Description=Property investment calculator API
After=network.target

[Service]
User=USER
WorkingDirectory=/path/to/checkout/backend
ExecStart=/path/to/checkout/backend/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8001
Restart=always

[Install]
WantedBy=multi-user.target
```

`/etc/systemd/system/property-frontend.service`

```ini
[Unit]
Description=Property investment calculator
After=property-backend.service

[Service]
User=USER
WorkingDirectory=/path/to/checkout/frontend
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start -- -H localhost -p 3010
Restart=always

[Install]
WantedBy=multi-user.target
```

nginx, inside the `server` block:

```nginx
location /api/ { proxy_pass http://127.0.0.1:8001; }
location / {
    proxy_pass http://localhost:3010;
    proxy_set_header Host $host;
}
```

Run `sudo systemctl enable property-backend property-frontend` once. After that, `./deploy.sh` installs, checks,
builds and restarts both services.

## Limits

Figures are before income tax and leave out stamp duty, negative gearing and depreciation. Land tax covers one person
with no other taxable land in the state, and its scales in `backend/app/calculations/property.py` need checking every
year. This is general information, not financial advice.

## The earlier app

This repository held a React mortgage calculator until December 2026. Its last commit is
`01cbc240ca7751f34ee2798e710fb6db3704f2d4`.
