# Changelog

Each version is a git tag. Versions 1.x are the earlier React mortgage calculator; 2.0.0 onward is this calculator.

## 3.1.1 (25 December 2026)

- A first repayment two months or more after settlement is refused. It used to be accepted, and put every repayment in the wrong
  month and tax year. A saved property with such a gap shows the message until one of the two dates is changed.
- "I already own" works for a purchase more than 29 years ago: the loan gets a longer term, so it starts at the purchase.
- Moving the settlement date moves a first repayment that would end up too far from it.

## 3.1.0 (25 December 2026)

Fixes from a code audit (PR #43).

- "Today" is the date on the user's device, or Sydney's when the API isn't told. It was the server's UTC date.
- Pasted statements read DR and CR marks, and use the description before a type column.
- A pasted depreciation schedule keeps its columns when a cell is empty.
- A cost named like a main column keeps its own column in the Excel export, and control characters no longer stop the export.
- Saved properties that can't be read are kept, and two open tabs no longer overwrite each other.
- The statement check is quick for long statements: 3,000 rows in a fraction of a second.
- Dates and tax years outside the supported range are refused with a 422.
- A very large daily-interest loan no longer overflows.
- The page sends `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`.
- Switching property clears the last one's figures.

## 3.0.1 (24 December 2026)

- Savings from paying off sooner corrected, and the refresh and reset buttons added (PR #39).

## 3.0.0 (24 December 2026)

- Reality check and "Pay it off sooner" (PR #38).

## 2.2.0 (24 December 2026)

- What if, finish in a chosen number of years, tax rate picker and the user guide (PR #37).

## 2.1.0 (24 December 2026)

- Real loans, bills, rent and tax reports (PR #36).

## 2.0.0 (24 December 2026)

- The property investment calculator, matching the Excel workbook (PRs #31 to #34).

## 1.0.0 to 1.4.1 (to 2 December 2026)

The earlier React mortgage calculator. `git tag -n` lists what each of its twelve versions changed.
