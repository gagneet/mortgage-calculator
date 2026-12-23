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

After-tax figures are for one Australian resident who owns the whole property. Companies, trusts, super funds, foreign
buyers and people on income support have different rules. Other income and tax brackets stay at today's level, and tax is
counted in the year it relates to. This is general information, not tax advice.

Two files hold rules that change, and need checking every July:

- `backend/app/calculations/tax.py`: income tax, stamp duty by state, and the negative gearing and capital gains rules
  that start on 1 July 2027. The capital gains tests use the worked examples in the
  [government's explainer](https://budget.gov.au/content/factsheets/download/tax-explainers-negative-gearing-capital-gains-tax.pdf).
- `backend/app/calculations/property.py`: land tax by state, for a person with no other taxable land there.

Not confirmed against an official 2026-27 source: Victorian and Northern Territory stamp duty (their sites refuse automated
reads), and Tasmania's, whose official page still shows the 2013 scale. The Act's order for using up waiting rental losses
isn't in the explainer, so they reduce the gain made after 1 July 2027 first.

## The earlier app

This repository held a React mortgage calculator until December 2026. Its last commit is
`01cbc240ca7751f34ee2798e710fb6db3704f2d4`.
