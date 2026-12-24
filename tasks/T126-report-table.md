# T126: A report table that works on a phone

Status: todo · Priority: P1 · Type: UX · Area: `frontend/components/Table.tsx`, new `lib/columns.ts`

## What's wrong
`DataTable` takes a list of headings and cells. The yearly table has 17 columns in one flat row, so on a phone the year scrolls out of sight and nobody can tell which row they are reading. There are no totals, no detail rows and no export. The repayment table draws 360 rows at once.

## Acceptance tests (write first)
- [ ] The first column stays in view when scrolling sideways, and the header when scrolling down.
- [ ] At most 8 columns show at first. Column groups (Income, Costs, Loan, Tax, Position) switch on and off, and the choice is remembered.
- [ ] A row can open to show its months or cost lines.
- [ ] A totals row where a total makes sense. Balances and rates never get one.
- [ ] Range control: 5, 10 or all years, starting from the current year.
- [ ] Under 640 px, each row shows the year and two chosen columns, and opens to the rest as a list.
- [ ] Real `<table>` markup with `scope`, a caption, and buttons with `aria-expanded`.
- [ ] Negative amounts have a minus sign as well as a colour.

## Implementation
1. Column definitions drive the table, the phone layout and the export (T120):

```ts
export interface Column<Row> {
  id: string; label: string; group: string;
  value: (row: Row) => number | string | null;         // raw: cents, rate or ISO date
  kind: "cents" | "centsExact" | "rate" | "date" | "year" | "text";
  total?: "sum" | "last" | "none";
  signed?: boolean; help?: string; primary?: boolean;   // primary shows on a phone
}
```

2. `<ReportTable columns rows detail={(row) => ...} caption />`. Formatting is by `kind`, using `lib/format.ts` only.
3. Sticky first column: `position: sticky; left: 0` with the surface colour behind it and a right border. The corner cell needs a higher `z-index` than both.
4. Repayments: group by tax year, closed. Open rows draw 12 months, so there is never a 360-row table in the page.
5. `help` text appears in a small button beside the heading (tap, not hover), such as what "Losses waiting" means.
6. Keep `DataTable` until the last use has moved, then delete it.

## Notes
No table library: the needs are small and fixed.
