# T125: Separate views instead of one long page

Status: todo · Priority: P1 · Type: UX · Area: `frontend/app/page.tsx`, new `components/Views.tsx`, `Results.tsx`

## What's wrong
Every result is on one page. On a phone, the results start about 5,800 px down, under every input. More reports on the same page would bury the answer further.

## Acceptance tests (write first)
- [ ] Views: Overview, Costs, Loan, Tax, Selling. Compare and Track join when T117, T118 and T107 land.
- [ ] The view is in the address (`?view=loan`), so Back works and a view can be bookmarked. No amounts go in the address.
- [ ] Changing an input never changes the view or the scroll position.
- [ ] Under 1024 px, a fixed bottom bar switches between Inputs and Results and shows the weekly cost.
- [ ] Keyboard: the views are links in a `nav` with `aria-current`. Focus moves to the view's heading.
- [ ] Works at 320 px wide with no sideways page scroll.

## Implementation
1. `useSearchParams` and `<Link scroll={false}>`. Next.js needs a `<Suspense>` boundary around `useSearchParams` in a static page, or the build fails.
2. Split `Results.tsx`: `Overview` (RentLedger, cash to buy, key figures, two charts), `Costs`, `LoanView`, `TaxView`, `SellingView`. Move the existing sections across; don't rewrite them.
3. Keep `analysis` and `inputs` in `page.tsx`. Views only receive data.
4. Small screens: render one of the two panels with `hidden`, so typed text and open sections survive switching.
5. The header line of each view is its answer, for example "Cleared in March 2051, 5 years early".
6. While recalculating, keep the old figures and set `aria-busy`. Don't show a spinner for a 100 ms wait.

## Notes
Layouts are in [DESIGN.md](DESIGN.md).
