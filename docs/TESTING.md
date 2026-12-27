# 0.1.0 verification

Actual local Linux Node 24.24.0 and Chrome for Testing headless shell 151.0.7922.34, using Playwright 1.62.1. The project suite passed **27 tests: 19 core + 8 actual browser tests**, no failures/skips, in approximately 5.5 seconds in this environment.

Coverage includes strict bounded CSV parsing, physical source line numbers, exact variant/location keys and leading zeros, duplicate/lookalike ambiguity, three-way changed ledger, zero vs blank vs missing, negative ledger vs invalid count, strict Shopify All states/profile rules, stale template and malformed key handling, review-only spreadsheet-safe labels, complete identity-coverage/unkeyed evidence, count template output limits, count-token/display-hint disagreement after an independent review, genuine local file picker, download contents, invalid UTF-8 replacement, clearing untouched demo snapshots on real input, and mobile/dark/keyboard UI.

The synthetic built-in dashboard has 22 distinct keys (2 changed ledger, 2 identity/invalid, 5 count discrepancy, 9 three-way match, 4 missing/not counted, 0 Not stocked). Screenshots of the actual browser were captured from those synthetic inputs; capture recorded no unexpected external requests.

No actual store, payment, customer data, merchant inventory, stock import, physical mobile, Firefox, Safari, or remote CI was used or authenticated. No accuracy or measured business outcome claim is made. A test can prove the documented arithmetic and software behavior on its fixtures, not the physical truth or timing of a real stocktake.
