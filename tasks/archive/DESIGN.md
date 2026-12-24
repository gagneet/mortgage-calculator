# Report screens

How the workbook's reports become web views. The rule throughout: **answer first, then a chart, then the table, with detail on request.** A workbook shows everything at once. A page can't, so each table starts with the few columns people decide on, and opens to the rest.

## Views

| View | Answers | Contains |
|---|---|---|
| Overview | What does it cost me? | Weekly cost, cash to buy, value against loan, year by year (closed) |
| Costs | Where does the money go? | Breakdown for a year, months, all years |
| Loan | When is it paid off? | Plan against actual, rate changes, repayments, if rates rise |
| Tax | What does tax change? | Taxable result, deductions, depreciation |
| Selling | When should I sell? | Profit by year, breakdown, against savings |
| Track | Is the bank right, and am I ahead? | Statement rows, checks, balance |
| Compare | Which one? | Properties, or loans |

```
Desktop, 1024 px and wider
+----------------------+--------------------------------------------------+
| My unit v  Saved     | Overview  Costs  Loan  Tax  Selling  Compare      |
| > The property       |                                                   |
| v Loan               | Cleared in March 2051, 5 years early             |
|   Amount             | [ required ] [ you pay ] [ interest ] [ saved ]   |
|   Rate               |                                                   |
|   Rate changes  (3)  | [ chart: balance as planned and as paid ]         |
| > Buying costs       |                                                   |
|   $118,400 cash      | Year     Interest  Principal  Lump sum  Balance   |
| > Holding costs      | > 2026-27   ...                                   |
|   $10,900 a year     | v 2027-28   ...                                   |
| > Tax                |     Jul 2027   6.00%  ...                         |
+----------------------+--------------------------------------------------+

Phone
+------------------------+
| Loan               v   |   view menu
| Cleared in March 2051  |
| [ chart ]              |
| 2026-27      -$8,200 > |   tap to open the row
|   Rent        $30,000  |
|   Costs      -$11,200  |
| 2027-28      -$8,900 > |
+------------------------+
| Inputs | Results  $380 |   fixed bar
+------------------------+
```

## Rules for every report

- **One kind of year.** Every table uses tax years, July to June, as the workbook does. Loan years stay in the API but leave the page.
- **Eight columns at most to start.** The rest are in groups that switch on.
- **The first column and the header stay in view.**
- **Rows open**: year to months, year to cost lines, sale to breakdown.
- **Chart and table show the same figures** with one switch between them.
- **Signs, not only colours.** Money out has a minus sign.
- **Whole dollars** in yearly tables. Cents in repayments and statement rows.
- **Past and future look different.** A line marks today. Actual figures say "Actual".
- **Every table exports** what is on screen, plus the hidden columns.
- **Empty lines are hidden**, with a count and a way to show them.
- Existing colours and fonts stay. Series colours keep their meaning across views: interest is always series 6, principal series 7.

## Where each workbook sheet goes

| Sheet | View | Task |
|---|---|---|
| Summary, inputs and fees | Inputs, "Cash to buy" on Overview | T121, T131 |
| Summary, yearly table | Overview, "Year by year" | T127 |
| Summary, sell table | Selling | T130 |
| Summary, charts | Costs, Overview, Loan | T122 |
| Monthly (both splits) | Loan, rows opened to months | T129, T113 |
| Paid, settlement | "Cash to buy" on Overview | T121 |
| Paid, bank statement | Track | T107 |
| Loan, Amortization | Loan, plan against actual | T129 |
| Depreciation-Schedule | Tax, "Depreciation" | T109 |
| Depreciation-Schedule, CPI and cash rate | Reference data behind the fields | T132, T108 |
| Loans Comparison | Compare, "Loans" | T117 |
| Year 1 to Year 30 | Costs, months of a chosen year | T128 |
| Income&Expenses | Costs, all years, 5 at a time | T128 |
| CostFlows | Chart on Overview (already there) | |
| Investments | Compare, "Properties", and the deposit plan | T118, T119 |

## Column by column

"API" is the field after T124. **New** means it doesn't exist today.

### Year by year (Summary, first table)

| Workbook column | On the page | API, `tax_years[]` |
|---|---|---|
| Year End | Year | `tax_year`, `months` |
| Principle Left | Loan balance | `loan_balance_cents` **new** |
| Principle Paid | Principal | `principal_cents` **new** |
| Interest Paid | Interest | `deductions.interest_cents` |
| Rent/Week | Rent a week, in detail | `weekly_rent_cents` **new** |
| Rentals | Rent | `rent_cents` |
| Agent Fee, Strata, Land Tax, Govt. Rates, Water, Insure, Misc/Repairs | Costs; each line when opened | `costs.*` **new** |
| EMI Diff | Not kept: it is the monthly bank fee | `costs.bank_fees_cents` **new** |
| Expenses | Costs. The workbook includes interest; the page shows it separately | `deductions.running_costs_cents` |
| Lumpsum | Lump sums | `lump_sum_cents` **new** |
| Cost/Mnth | Cash a month, in detail | derived |
| Int. Rate | Rate at year end | `annual_rate` **new** |
| Interest Lost | Replaced by "Against savings" on Selling | `sale.ahead_of_savings_cents` |
| -ve Gear | Tax, from real tax brackets | `tax_cents` |
| Costs, Inflow/Year | Not kept: both add tax savings to cash | |
| Cost/Year | Cash after tax | `after_tax_cents` |
| Market | Growth this year, in detail | derived |
| Market Price | Value | `property_value_cents` **new** |

### If you sell (Summary, second table)

| Workbook column | On the page | API, `tax_years[]` |
|---|---|---|
| Culm. Inflow, Culm. Cost | Cash so far | `cumulative_cents` |
| Year P/L | Cash after tax | `after_tax_cents` |
| Sold In-Hand | Cash in hand | `sale.in_hand_cents` |
| P/L Sold, Total Returns | Profit | `sale.profit_cents` |
| Culm. Int. | Interest paid so far | running total |
| Property vs Interest | Against savings | `sale.ahead_of_savings_cents` |
| Dep. Prime, Dep. Diminish | Depreciation on Tax, before tax rather than multiplied by a rate | `deductions.building_cents`, `fixtures_cents` |
| Cost of Holding | Cash put in so far | `sale.cash_put_in_cents` |

### Months (Year 1 to Year 30)

Rows: each rent, then each cost line, then Total costs and Net. Columns: July to June, Total, Average. From `months`, cut by tax year. A phone shows one month as a list.

### Repayments (Monthly, Loan, Amortization)

| Workbook column | On the page | API, `months` |
|---|---|---|
| Month, Date | Date | `date` |
| Mortgage Annual Rate | Rate | `annual_rate` |
| Beginning, End Bal. | Opening, Closing | `opening_cents`, `closing_cents` |
| Actual Interest | Interest | `interest_cents` |
| Principle | Principal | `principal_cents` |
| EMI | Repayment | `payment_cents` |
| Bank EMI | Required, in detail | `required_cents` **new** |
| Lumpsum | Lump sum | `lump_sum_cents` **new** |
| Days | Days, in daily mode | derived |
| Term | Months left, in detail | derived |
| Days Missed, Rent/Month | Months report on Costs | `rent_cents` |
| Reference Deposit Rate, Cumulative Amt, Cumulative Int. | Not kept: the savings comparison covers it | |
| Scheduled balance (Amortization) | Planned line on the chart | `scheduled_balance_cents` **new** |

### Statement rows (Paid)

Date · What · In · Out · Balance · Expected interest · Difference. A summary above it: balance, principal paid, interest paid, ahead of schedule.

### Compare loans

Rows: rate, repayment (weekly, fortnightly, monthly, yearly), upfront fees, yearly fees, cashback, cost over 2 and 5 years, pays for itself in, offset, redraw, extra repayments. Columns: current loan and up to three offers.

### Compare properties

Rows: price, deposit, cash to buy, loan, repayment, costs a year, weekly cost before and after tax, yield, profit in a chosen year. Columns: up to four saved properties.

## Workbook faults not to copy

- Depreciation is multiplied by the tax rate twice in Total Returns.
- Insurance added to the loan is treated as if it paid for the property.
- Letting costs can be counted in both the agent fee and Misc.
- One flat tax rate, no selling cost base, and no rules from July 2027.
