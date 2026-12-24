# Keep the engine in Python

Decided 24 December 2026.

A browser waits about 90 ms for an answer, and most of that is the network and the server. The calculation was the
smaller part, so C or C++ would save at most about 15 ms. It would cost a compiler step on the server and in CI, memory
safety, and a second language for tax rules that change every July.

## What was done instead

| 30-year analysis, one rate change and extra repayments | Median | 95th percentile |
|---|---|---|
| Before (`66118f6`) | 30.1 ms | 37.2 ms |
| After, with the monthly ledger added | 14.1 ms | 14.5 ms |

Both were measured on the production server with `python -m tests.bench`, 200 runs each. The task backlog's 17 ms came
from a different machine, so compare the ratio and not the figures.

- Repayment dates are built once and cached, without `relativedelta`.
- Returns for every year of sale are found together as one numpy matrix.
- Loan runs that would give the same answer are skipped.

## When to look again

Only if a Monte Carlo model comes back. Then, in this order: numpy across scenarios, Numba, and last a small C++ module
for that loop only.
