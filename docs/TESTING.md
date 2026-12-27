# 0.1.0 verification

Actual local Linux Node 24.24.0 and Chrome for Testing headless shell 151.0.7922.34, using Playwright 1.62.1. The project suite passed **27 tests: 19 core + 8 actual browser tests**, no failures/skips, in approximately 5.5 seconds in this environment.

Coverage includes strict bounded CSV parsing, physical source line numbers, exact variant/location keys and leading zeros, duplicate/lookalike ambiguity, three-way changed ledger, zero vs blank vs missing, negative ledger vs invalid count, strict Shopify All states/profile rules, stale template and malformed key handling, review-only spreadsheet-safe labels, complete identity-coverage/unkeyed evidence, count template output limits, count-token/display-hint disagreement after an independent review, genuine local file picker, download contents, invalid UTF-8 replacement, clearing untouched demo snapshots on real input, and mobile/dark/keyboard UI.

The synthetic built-in dashboard has 22 distinct keys (2 changed ledger, 2 identity/invalid, 5 count discrepancy, 9 three-way match, 4 missing/not counted, 0 Not stocked). Screenshots of the actual browser were captured from those synthetic inputs; capture recorded no unexpected external requests.

No actual store, payment, customer data, merchant inventory, stock import, physical mobile, Firefox, Safari, or remote CI was used or authenticated. No accuracy or measured business outcome claim is made. A test can prove the documented arithmetic and software behavior on its fixtures, not the physical truth or timing of a real stocktake.

## 0.2.0 movement evidence verification

The original v0.1 suite and exact example report remain compatible. The new local Linux suite ran **51 tests** (39 core including the original 19, and 12 real Chrome tests) with no failures/skips in about 9.2 seconds, using Node 24.24.0, Playwright 1.62.1, Chrome for Testing 151.0.7922.34.

New gates: strict known-offset leap/date/time validation; duplicate and malformed lookalike event IDs; positive/negative/zero delta and quantity-basis guards; full-window residual and absence distinction; exact Shopify variants, cross-warehouse atomic pair and counterpart failure; same snapshot/count time and effective/recorded time crossing; late/backdated/future entries; global unkeyed source holds; no implicit missing movement; time-specific descriptive variance only for internally consistent evidence; timed template without changing the original template; 10,000 synthetic events; original report regression. Real browser gates include movement file input, hostile markup displayed as text, exact JSON, stale/invalid input invalidation, movement sample isolation, actual timed template download and portrait quick jumps to visible results.

Actual Chrome screenshots of the synthetic examples were captured with zero unexpected external network requests. The movement lab contains nine exact keys: three blocked, one unexplained, one count-timing unresolved, one no-event, and three arithmetic-consistent. This verifies deterministic software arithmetic, not real-world ledger correctness. Remote v0.2 CI, real shop APIs/imports, physical devices and other browser engines have not been tested here.
