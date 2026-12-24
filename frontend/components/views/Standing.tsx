// @featuretrace:property-analysis — the loan today, and what extra payments have done
// Layer: frontend
// Data flow: Analysis.standing -> Standing -> LoanView
// Related: backend/app/calculations/payoff.py, frontend/components/views/LoanView.tsx
import Link from "next/link";
import type { Standing as Facts } from "@/lib/api";
import { dollars, duration, monthName, percent } from "@/lib/format";
import { Figure } from "../Table";

/** Facts only: today's balance, rate and payment. Guesses about later rates belong on "Pay it off sooner". */
export default function Standing({ standing: s }: { standing: Facts }) {
  const short = s.needed_cents - s.paying_cents;
  const late = s.months_at_this === null ? null : s.months_at_this - s.months_left;
  const cut = s.needed_without_cents - s.needed_cents;
  return (
    <section aria-labelledby="standing-heading">
      <h2 id="standing-heading" className="mb-4">If nothing changes from today</h2>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
        <Figure label="Rate today">{percent(s.annual_rate)}</Figure>
        <Figure label="You pay a month">{dollars(s.paying_cents)}</Figure>
        <Figure label="Needed to finish on time">{dollars(s.needed_cents)}</Figure>
        <Figure label="At what you pay now">{s.finishes ? monthName(s.finishes) : "Never clears"}</Figure>
      </dl>
      <div className="mt-6 max-w-[62ch] space-y-2">
        {short > 100 && (late === null || late > 0) ? (
          <p>
            {dollars(s.paying_cents)} a month at {percent(s.annual_rate)}{" "}
            {late === null ? "doesn't cover the interest" : `takes ${duration(s.months_at_this!)}, ${duration(late)} longer than the ${duration(s.months_left)} left`}.
            About {dollars(s.owed_at_end_cents)} would still be owed in {monthName(s.term_ends)}, so expect your lender to raise the minimum to about {dollars(s.needed_cents)}, even if
            the rate never moves again.
          </p>
        ) : late !== null && late < 0 ? (
          <p>You finish {duration(-late)} before the loan&apos;s end in {monthName(s.term_ends)}.</p>
        ) : (
          <p>You&apos;re on track to finish by {monthName(s.term_ends)}.</p>
        )}
        {s.ahead_cents > 0 && (
          <p>
            Your extra payments and any offset have taken about <strong>{dollars(s.ahead_cents)}</strong> off what you owe.
            {s.months_sooner !== null && s.months_sooner > 0 && ` At the same payment that's ${duration(s.months_sooner)} sooner and ${dollars(s.interest_saved_cents!)} less interest than without them.`}
            {cut > 100 && (late === null || late >= 0) && ` Your lender counts them by lowering the minimum, by about ${dollars(cut)} a month, not by shortening the loan. Keep paying ${dollars(s.needed_without_cents)} to turn them into time.`}
          </p>
        )}
        <p><Link className="underline" href="/?view=what-if" scroll={false}>Try other rates, payments or a finish date</Link></p>
      </div>
    </section>
  );
}
