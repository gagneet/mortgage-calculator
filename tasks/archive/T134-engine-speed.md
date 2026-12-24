# T134: Keep Python, and make it faster

Status: done · Priority: P2 · Type: Performance · Area: `backend/app/calculations/loan.py`, `backend/app/calculations/returns.py`, `check.sh`

As built: measured at 14.1 ms on a slower machine than the one in this task, where the old engine took 30.1 ms.

## What's wrong
A full analysis takes about 17 ms of calculation. From a browser, a request takes about 90 ms, so most of the wait is network and server overhead. T111 and T118 will run several analyses for each change.

Measured for one 30-year schedule: Python 1.9 ms, Python with the change below 0.7 ms, C 0.003 ms.

## Acceptance tests (write first)
- [x] Results are unchanged: `test_engine` and `test_tax` pass as they are.
- [x] A 30-year analysis takes under 13 ms on the machine where it takes 17 ms today.
- [x] `tests/bench.py` prints the median and 95th percentile. It reports only, so a slow CI machine can't fail the build.
- [x] The decision and the figures are recorded in `docs/decisions/engine-language.md`.

## Implementation
1. Build the dates once. `relativedelta` runs 1,500 times in each analysis and is the largest single cost:

```python
def due_dates(start: date, months: int) -> list[date]:
    out = []
    for k in range(months):
        year, month = divmod(start.year * 12 + start.month - 1 + k, 12)
        out.append(date(year, month + 1, min(start.day, calendar.monthrange(year, month + 1)[1])))
    return out
```

2. `after_tax`: work out tax years from the month number, not from dates. Steps 1 and 2 were tried on a copy: 16.7 ms became 11.5 ms and every test passed.
3. Next largest: `internal_rate` runs 50 steps for each of 30 selling years. Work out all years together as a numpy matrix. Not tried yet.
4. `analyse` runs `amortise` three times. Skip `plain` when there are no rate changes, and skip `scheduled` when nothing extra is paid.
5. The page already waits 150 ms after typing and cancels old requests. Leave that alone.

## Notes
**Decision: stay with Python.** C or C++ would save at most about 15 ms of a 90 ms wait. In return you'd maintain a compiler step on the server and in CI, memory safety, and a second language for tax rules that change every July.

Look again only if you bring back the Monte Carlo model. In that case, in this order: numpy across scenarios (10,000 loans over 30 years took 92 ms), then Numba, then a small C++ module through pybind11 for that loop only.
