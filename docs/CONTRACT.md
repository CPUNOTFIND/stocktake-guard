# Data contract

Three user-selected UTF-8 CSV files are independent observations. Role assignments (baseline, count, current), location names, item unit and snapshot order are not inferred by the software. The tool assumes the same unit and item/location identity in each file; verify that premise.

CSV parser supports comma delimiters, CRLF/LF/CR record endings, BOM, escaped double quotes and quoted newlines. It rejects duplicate normalized headers, ragged records, bad quotes and malformed UTF-8 file input. It bounds input to 5 MiB, 50,000 data records, 80 columns, 1,000,000 fields, 4,096 UTF-16 code units per cell. Identity components are exact strings bounded to 160 code units and cannot contain ASCII controls. Required key components cannot be blank. Empty optional Shopify options remain distinct from other text. Whole ledger quantities are signed integers within ±1,000,000,000; count is a nonnegative integer or blank. Numeric zero is a value. The Shopify explicit Not stocked ledger state is not numeric.

Grouping joins the exact tuple, never normalized labels; a NFKC/case/edge-whitespace lookalike map is detection only. Duplicate occurrences remain unresolved evidence, never summed. Source physical start-line numbers survive quoted multiline records. A row with an unkeyed identity is reported separately; missing records become union exceptions rather than fabricated zero balances. Identity uncertainty blocks numeric comparisons.

The three-way status precedence is identity, invalid, missing ledger, changed ledger (numeric difference or state transition), Not stocked, uncounted, discrepancy, match. A physical count is never treated as a proposed quantity. Ledger movement can be caused by transactions, adjustments, wrong basis, or other changes, which the app cannot classify. A same-quantity snapshot can hide offsetting movements.

Exact report schemaVersion 1: profile, scope notice, per-key rows with both numeric descriptive differences where supported, source record line references and raw chosen quantity literals, flags, status counts, location summary, source-level issues and identity-coverage boolean. Only required evidence fields are retained; unselected source columns are excluded. Review-only CSV uses explicit text prefixes for display keys, preserves source issue rows and marks incomplete identity coverage on each row.

A count template's K1 key encodes JSON tuple (profile, exact key parts, baseline quantity/state) using percent encoding. It does not encrypt, sign or attest anything. Count parser does not mix K1 keys and raw identity columns. Optional present item/location/baseline hint columns must exactly agree with the decoded token; mismatch is an identity review without numeric differences. Template output stays within reimport size and cell bounds. Preserve the token and only edit counted. Matching baseline amounts do not prove the same count session.


The v0.2 optional movement evidence module retains the original comparison schema. See [Movement evidence contract](MOVEMENT_EVIDENCE.md).
