# Market research: AU, India, US mortgage calculators (2026-12-02)

This research was gathered to steer the calculator's roadmap. Figures flagged "blog" are indicative only. **Verify every threshold before hard-coding it.** Resulting tasks: `tasks/T023`–`T031`.

## 1. How lenders calculate interest

| Market | Convention | Benchmark |
|---|---|---|
| **AU** | Daily reducing balance: `Σ_days (balance − offset) × r/365`, charged monthly. The repayment is set by the standard annuity formula at r/12. | RBA cash rate (4.85% after the 3 Nov 2026 hike). The lender's standard variable rate is roughly cash + 1.5 to 2.5 pts and is not contractually tied to it. |
| **India** | Mostly monthly reducing (annual reducing is legacy). A 2026 RBI draft directive proposes daily reducing; not confirmed final. | EBLR = repo + spread (about 2.25 to 3.5 pts), reset at least quarterly. Rate rises usually **extend the tenure**, not the EMI. |
| **US** | Monthly, 30/360. | Fed funds → prime. A 30-year fixed tracks the 10-year Treasury plus a spread. |

**Size of the effect ($600k, 6%, 30 years):** daily accrual on actual days adds about $1,250 (0.18%) over monthly. The basis matters only when repayments are more frequent than the lender re-reads the balance (e.g. weekly repayments on a monthly-reducing loan). That is why it is modelled as `interestBasis`.

**The difference that matters most is accelerated fortnightly** (half the monthly repayment every fortnight). It pays off a 30-year loan in about 24.5 years and saves roughly $150k of interest. True fortnightly amortisation saves almost nothing. Implemented as `accelerated` (T012).

Sources: [Macquarie](https://www.macquarie.com.au/help/personal/home-loans/understanding-your-home-loan-interest-rates-and-fees/understanding-your-home-loan-interest.html) · [ANZ](https://www.anz.com.au/personal/home-loans/your-loan/understanding/) · [UNSW](https://www.unsw.edu.au/newsroom/news/2023/09/why-you-re-probably-paying-more-interest-on-your-mortgage-than-y) · [ICICI](https://icicibank.com/blogs/home-loan/monthly-reducing-balance-method-for-calculating-interest) · [RBI draft 2026](https://rbi.org.in/scripts/Bs_viewcontent.aspx?Id=5143) · [Fannie Mae F-1-09](https://guide-servicing.fanniemae.com/svc/f-1-09/processing-mortgage-loan-payments-and-payoffs) · [RBA SMP Nov 2026](https://www.rba.gov.au/publications/smp/2026/nov/overview.html)

## 2. Property types

| Item | House (Torrens) | Apartment / unit (strata) | Townhouse / villa (strata or community) |
|---|---|---|---|
| Strata / body-corporate levies | none | admin + capital works fund, national average ~$3.1k–3.8k/yr | lower, often $1k–3k/yr |
| Special levies | — | possible, sometimes $10k+ per lot (blog) | possible |
| Building insurance | owner pays, ~$1.5k–3k+ | in levies (contents only) | varies by scheme |
| Land value share | high: land tax, growth | low: more depreciation | medium |
| Lending | standard | **< 40–50 m²:** some lenders and LMI insurers decline, or cap LVR at 60–80% | standard |
| Duty | standard | **VIC off-the-plan concession** (contracts until about Apr 2027, pending legislation) | same if strata |

**India:** society maintenance (per sq ft per month); carpet vs super built-up area (super built-up is 25–40% larger, and RERA requires carpet-area pricing); stamp duty 5–7% + registration ~1% (varies by state, some states give women a concession); GST 5% on under-construction homes (1% affordable), none on ready-to-move.
**US:** HOA fees; property tax 0.3–2.2%/yr; homeowners insurance (HO-6 for condos); PMI above 80% LTV, which can be cancelled at 80% and ends automatically at 78% (Homeowners Protection Act). Payment shown as PITI + HOA.

Sources: [NSW strata levies](https://www.nsw.gov.au/housing-and-construction/strata/living/levies-finances-insurance) · [Microburbs levy whitepaper](https://www.microburbs.com.au/research/strata-levies-whitepaper) · [Savings.com.au floor size](https://www.savings.com.au/home-loans/minimum-maximum-floor-plan-land-size) · [SRO VIC off-the-plan](https://sro.vic.gov.au/offtheplan)

## 3. Features of leading calculators

Survey: Moneysmart, CommBank, Canstar and RateCity (AU); SBI, HDFC, Bankbazaar and ClearTax (India); NerdWallet, Bankrate, Zillow and CFPB (US).

| Feature | AU | IN | US | Status here |
|---|---|---|---|---|
| Repayment, total interest, amortisation table (CSV) | must | must | must | table/CSV missing → T027 |
| True monthly cost (levies, rates, insurance / PITI + HOA) | must | nice | must | **done** |
| Borrowing power with APRA +3 pt buffer | must | nice (FOIR) | nice (DTI) | T026 |
| Rate-rise stress test (+1/+2/+3) | must | must | nice | T013 |
| Extra / lump-sum repayments; India: reduce tenure vs reduce EMI | must | must | must | extra done; lump sum and EMI choice → T031 |
| First-home 5% Deposit Scheme (uncapped since 1 Oct 2025, price caps) + state FHB duty | must | — | nice | T015 / T028 |
| Offset / redraw | must | nice | — | done |
| Comparison rate / "true cost incl. fees" | nice | — | APR nice | T026 |
| Fixed/variable split, interest-only, refinance | nice | nice | nice | T014 and later |

## 4. Charts and guidance

- **A balance-only line is not enough.** It shows the payoff date but hides the cost. Add, in order of value:
  1. Principal vs interest per year (stacked bars), which shows the front-loaded interest.
  2. Cumulative interest, or a total-cost breakdown.
  3. A strategy overlay (baseline / extra / offset / accelerated) labelled with payoff date and interest saved (T023).
- **CFPB Loan Estimate testing:** plain labels and a few headline numbers raised comprehension 29% ([CFPB report](https://files.consumerfinance.gov/f/201207_cfpb_report_tila-respa-testing.pdf)). Lead with three numbers: repayment, total interest, payoff date.
- **Fan charts work for lay users when explained** ([BoE SWP 1196, 2026](https://www.bankofengland.co.uk/working-paper/2026/anchors-aweigh-the-effect-of-communicating-forecast-uncertainty)). Say "1 in 10 chance below" and "8 in 10 outcomes in the band", not P10/P90. **Done** in the Monte Carlo panel. Follow-up: chart equity (value − loan) on its own (T023).
- **Process guidance:** the 3-step header explains the form, not the purchase. A "what happens next" checklist with the cash needed at each stage is more useful: pre-approval → scheme check → building or strata report → exchange and deposit → duty → settlement (T029).
