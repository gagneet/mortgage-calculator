# Property investment calculator

Answer one sentence and see what a property really costs you each week, at today's rent, rate and rules, with nothing assumed to grow.

What an Australian investment property costs or pays you each week. It covers the loan, strata, council rates, water
and sewerage, land tax, insurance and upkeep for a house, townhouse, villa, apartment or unit, then projects cash flow
and equity over the loan term. It also tracks a real loan against the bank's statement, compares properties and loans,
and works out the result of selling in any year. "Pay it off sooner" tries other payments, finish dates and rates
without touching the saved property. Real bills, rent changes, agent fees, land tax notices and owners' depreciation
reports can replace the estimates. Properties are saved in the browser only.

**[User guide](docs/USER_GUIDE.md)**: what each view shows, where to enter things, and how to read the answers.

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

All paths start with `/api/property`. Requests are described in `backend/app/models/property.py`; the interactive
documentation pages are switched off because the site is public.

| Path | What it does |
|---|---|
| `GET /options` | Dwelling types, typical costs, states, cash rate and inflation history |
| `POST /analyse` | The whole analysis: years, tax years, months, loans, stress, the loan as it stands, and what to pay to finish in each number of years |
| `POST /reconcile` | Checks a loan's statement against daily interest |
| `POST /compare-loans` | The current loan against up to four offers |
| `POST /export` | The analysis as an Excel file |

`as_of` sets the day to treat as today. The page sends the date on the user's device; without it the API uses today's date in Sydney.
The first repayment must be less than two months after settlement. Dates run from 1980 to 2250 and tax years from 1980 to 2300, and a statement holds up to 3,000 rows. Anything outside those gets a 422.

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

nginx, once in the `http` block (a file in `/etc/nginx/conf.d/`):

```nginx
# Behind a Cloudflare tunnel every request comes from loopback, so the visitor is Cloudflare's CF-Connecting-IP,
# trusted only when the request did come from loopback. Without a tunnel, use $binary_remote_addr as the key.
map "$remote_addr|$http_cf_connecting_ip" $mortgage_client_ip {
    "~^(127\.0\.0\.1|::1)\|(?<mortgage_cf>[0-9A-Fa-f:.]+)$" $mortgage_cf;
    default $remote_addr;
}
limit_req_zone $mortgage_client_ip zone=mortgage_api:10m rate=10r/s;
```

and inside the `server` block:

```nginx
add_header Strict-Transport-Security "max-age=31536000" always;
location /api/ {
    client_max_body_size 1m;
    limit_req zone=mortgage_api burst=30 nodelay;
    limit_req_status 429;
    proxy_pass http://127.0.0.1:8001;
}
location / {
    proxy_pass http://localhost:3010;
    proxy_set_header Host $host;
}
```

The API is public and each request costs CPU, so nginx limits it: ten requests a second for each visitor, with a burst of 30, and
bodies up to 1 MB. The page recalculates at most about seven times a second, and its largest request, a 3,000-row statement, is
under 200 KB. A request over a limit gets a 429 or a 413.

The page sends `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy` itself (`frontend/next.config.ts`). nginx adds
`Strict-Transport-Security`, as above: it tells browsers to use HTTPS for a year, so leave it out of a site served over plain HTTP.

On macOS the same two commands run as launchd services instead: `com.gagneet.property-backend` and
`com.gagneet.property-frontend`, each a file in `/Library/LaunchDaemons` with `UserName`, `WorkingDirectory`, `KeepAlive` and,
for the page, `NODE_ENV=production` and node on `PATH`. `./deploy.sh` restarts whichever kind the machine has.

Run `sudo systemctl enable property-backend property-frontend` once. After that, `./deploy.sh` installs, checks,
builds and restarts both services. Run it from a terminal: the restart asks for the sudo password. The build replaces the files
the running page serves, so if the restart fails, run `sudo systemctl restart property-backend property-frontend` straight away.

## Limits

After-tax figures are for one to four Australian residents, each taxed on their share. Land tax uses the scale for one
owner. Companies, trusts, super funds, foreign
buyers and people on income support have different rules. Other income and tax brackets stay at today's level, and tax is
counted in the year it relates to. A chosen tax rate applies to every dollar, so a loss that crosses into a lower band saves less than shown.
The stamp duty estimate is on the whole price. For a house and land package enter the real duty, which is often on the land alone. Building
loans paid out in stages aren't covered. This is general information, not tax advice.

These hold rules or figures that change, and need checking every July:

- `backend/app/calculations/tax.py`: income tax, stamp duty by state, and the negative gearing and capital gains rules
  that start on 1 July 2027. The capital gains tests use the worked examples in the
  [government's explainer](https://budget.gov.au/content/factsheets/download/tax-explainers-negative-gearing-capital-gains-tax.pdf).
- `backend/app/data/rules.json`: rent increase rules for each state, the ACT rents index, the lenders' test and the average investor rate.
  Check it every quarter: a test fails after 200 days.
- `frontend/components/TaxInputs.tsx`: the tax rates offered by income band.
- `backend/app/calculations/property.py`: land tax by state, for a person with no other taxable land there.
- `backend/app/data/`: cash rate and inflation history from the Reserve Bank. `tests/test_reports.py` fails when a file
  was last checked more than 13 months ago.

Not confirmed against an official 2026-27 source: Victorian and Northern Territory stamp duty (their sites refuse automated
reads), and Tasmania's, whose official page still shows the 2013 scale. The Act's order for using up waiting rental losses
isn't in the explainer, so they reduce the gain made after 1 July 2027 first.

## Versions

Each version is a git tag, and [CHANGELOG.md](CHANGELOG.md) says what it changed. The number is kept in `frontend/package.json`,
`frontend/package-lock.json` and `backend/app/main.py`: change all three together, then tag the merge as `vX.Y.Z`.

## The earlier app

This repository held a React mortgage calculator until December 2026. Its last commit is
`01cbc240ca7751f34ee2798e710fb6db3704f2d4`.
