# T026 — Borrowing power (APRA buffer) and true cost incl. fees

Status: todo · Priority: P1 · Research §3

## Acceptance tests (write first)
- [ ] `estimateBorrowingPower({ grossIncome, expenses, otherDebts, rate, termYears })` assesses at rate + 3 pts (APRA buffer) using the HEM-style floor for expenses. Unit-test it against one worked example from a public calculator.
- [ ] Upfront and ongoing loan fees (application, annual package) feed a "true cost including fees" figure and an effective rate. This is the user's own comparison rate; label it as distinct from the regulated $150k / 25-year comparison rate.
