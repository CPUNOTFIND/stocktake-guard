# Local review and safety

No shop credentials, payments, inventory update, database access, uploads or network-dependent logic exist. The runtime reads only CSV text that a user pastes or files that are explicitly selected. It uses text nodes for data and a restrictive Content Security Policy, with no evaluation of formula strings or HTML. Do not upload customer/order records; the tool only needs scoped inventory columns.

The original CSV is not written back. Changing inputs invalidates the displayed report, and replacing a fictional demo input clears the other untouched fictional inputs; a rejected file replacement clears its old input rather than silently retaining stale data. No browser storage API is used by the app. Browser history, extensions and the user's downloaded artifacts are outside this guarantee.

The exact JSON report and count template may reveal product/warehouse names and quantities. Review before sharing. The human-readable CSV and count template hints prefix user-controlled display identifiers with literal `text:`; the encoded `count_key` is a data identifier of the form `K1:<encoded-value>`, not a formula or authenticity signature. When a generated count sheet has its hint columns, they must agree with the token; an inconsistent hint is blocked from numeric comparison. This cannot verify correct physical counting or detect every moved/edited row. These files are not store imports. Do not strip prefixes and treat their content as trusted spreadsheet formulas.

Quantity and identity validation is intentionally strict. Missing, blank, invalid, duplicate, ambiguous, stale and Not stocked are not treated as zero. A three-way match verifies only numerical equality of supplied snapshots, not the physical count itself, movement history, permissions, timestamps, identity policy or source-system correctness. Review variance in the relevant platform's authorized adjustment workflow. Never assume that a count can be rebased over ledger movements without additional evidence.

Report defects using small synthetic CSVs. Do not send private inventory, customer, employee or payment details.


## Optional v0.2 evidence input

Movement replay consumes only explicitly supplied, scoped signed on-hand records and timestamps. It does not read or transmit an order/customer ledger, call any merchant endpoint, or generate an adjustment/import file. An opaque event ID and transfer ID are not authenticity signatures. Duplicate events, unkeyed inputs, incomplete atomic pairs, ambiguous timing and unexplained residual remain review findings. Missing offsetting records may cancel, so arithmetic agreement is not proof of complete evidence. See [movement contract](docs/MOVEMENT_EVIDENCE.md).

Movement-only real upload clears untouched fictional snapshots rather than mixing demo with actual data; changed observations, invalid UTF-8 replacement or changed timestamp invalidates replay results and download availability. The movement JSON contains scoped identifiers, timestamps and quantities; review before sharing. No spreadsheet-formula execution or movement CSV export is supplied.
