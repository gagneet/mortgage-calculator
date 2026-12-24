# T151: A bill due a few days early is counted twice

**Status:** in-progress · **Priority:** P2 · **Type:** Bug

A quarterly line planned for February, with its real bill dated 29 January, kept both. The year came out one instalment
too high until it ended. `with_actuals()` now drops the plan's instalment in the month after the last bill, when that
bill falls in a month with nothing planned.

`check_bills()` expected the old answer for an October bill against a November plan (290,000). It is now 260,000.
