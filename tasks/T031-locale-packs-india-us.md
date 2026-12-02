# T031 — Locale packs: India and US

Status: todo · Priority: P3 · Research §1–3

## Approach
Do not add `if (country === …)` branches. Introduce a `locale` config object: currency and number format (₹ lakh/crore), benchmark (repo + spread / prime), default interest basis (India: monthly reducing), cost lines (India: society maintenance, GST, registration; US: property tax %, HOA, PMI), tax deductions (India: Sec 24(b) / 80C, old regime only), and labels (EMI, PITI).

## Acceptance tests (write first)
- [ ] `formatMoney(1234567, 'en-IN', 'INR')` gives `₹12,34,567.00`.
- [ ] US: PMI is added above 80% LTV and drops off when the scheduled balance reaches 78% of the original value (Homeowners Protection Act).
- [ ] India: GST 5% is added only when `underConstruction`, and 1% for affordable housing.

Start only after T016 (Vite). It is P3 because the app is AU-first.
