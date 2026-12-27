# Stocktake Guard

[**Try the hosted fictional sample demo →**](https://cpunotfind.github.io/stocktake-guard/) · [Download offline release](https://github.com/CPUNOTFIND/stocktake-guard/releases/latest)

Try the fictional warehouse: jump to results, select item 001 at North, and inspect the 10 → 8 → 7 ledger conflict. Use the offline download for your own private local files.

**Your physical count and your current inventory balance are not always the same observation.**

Stocktake Guard is a small offline inventory review workbench. Give it three CSVs: the ledger you exported before the count, the actual physical count, and a fresh ledger after counting. It finds changed ledger quantities, exact identity conflicts, missing counts, explicit zero counts and discrepancies **before you review any stock adjustment**.

![Actual offline Stocktake Guard dashboard, showing the synthetic warehouse reconciliation](docs/v02-demo.png)

No account, e-commerce API, SQL database, runtime package, uploads, or stock writes. It never produces an inventory-adjustment/import file. This is an independent read-only reviewer, not a warehouse management system or a substitute for an authorized, controlled stocktake.

## New in 0.2: explain ledger changes with timed movement evidence

The original three-way review remains intact. An optional fourth input lets you replay a scoped, normalized signed movement log against real observation times, inspect which supplied changes occurred before/after the physical count, and see **unexplained residual** instead of interpreting a stale count as a correction.

![Actual v0.2 movement evidence lab in Chromium](docs/movement-demo.png)

Use **Load movement lab sample** to see a fictional before 10 → counted 8 → current 7 case where a −2 move before counting and a −1 move after counting reproduce the ledger. The original review still says *Ledger changed*. In the same example, other keys deliberately have a duplicate event, an incomplete transfer, a late-recorded movement, a count-time tie and a nonzero residual.

The optional movement CSV uses exact selected item/location columns plus `event_id,effective_at,recorded_at,kind,delta,transfer_id` (pair ID only required for transfers). Supply baseline/current snapshot timestamps with known UTC offset; add optional `count_at` to each physical count row or use **Timed count template**. Events must be signed **on-hand** changes, not reserved/available changes, order records, or absolute set balances. No native transaction CSV adapter is implied.

When eligible deltas reproduce the ledger, the tool can reconstruct the expected quantity at the count point only if timing and identity evidence are usable. Otherwise it shows the logged net and residual or explicitly holds the replay. Duplicate IDs, non-atomic/incomplete transfers, unkeyed rows, cross-boundary or late-recorded entries are never silently repaired. Equal sums do not prove log completeness or safe adjustment.

[Full movement evidence contract](docs/MOVEMENT_EVIDENCE.md) · [Fictional sample files and actual JSON](examples/movement/README.md) · [Actual detail view](docs/movement-detail.png) · [Mobile quick-jump view](docs/movement-mobile.png)

`M.replay` is a separate deterministic module for developer tests. Its only export artifact is exact review JSON; no store-compatible import format or write operation.

## Quick start

1. Download and extract the source, then open **index.html**. A fictional warehouse example loads automatically.
2. Choose Generic SKU + location or Shopify All states format. Load the baseline (before), your count, and a fresh current snapshot (after). You may paste CSV instead of choosing files. Replacing or editing one fictional sample input automatically clears the other untouched sample files to prevent mixing demo and real observations.
3. Click **Run triple check**. Filter the evidence register by status/location, select an item to see original line numbers, and inspect the ledger drift and physical variance separately.
4. Optionally use Movement evidence to review signed, timestamped movement rows; this never replaces the original finding. Export the exact JSON report for traceability or a human-readable **review-only CSV**. Investigate discrepancies in your usual stocktake workflow; the tool cannot authorize a change.

No installation is needed for normal usage. If a browser restricts local-file scripts, run a local static server from the extracted folder:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8000/`. The application does not upload the selected CSVs to the server.

### Why three snapshots?

Suppose your before ledger has **10** units, the physical count was **8**, and your new ledger has **7**. The baseline variance is **−2** but ledger drift is **−3**. A two-way comparison of 7 against 8 could make the old count look like a +1 correction. Stocktake Guard instead marks the row **Ledger changed**, because stock movements or other updates intervened. It does not infer their timing, legitimacy, or a corrected stock quantity.

![Actual selected conflict evidence, with the three source rows and separate numerical differences](docs/v02-conflict.png)

## Input profiles

UTF-8 comma-separated CSV, with a header row. Ordinary quoted cells, escaped quotes, CRLF/LF, BOM and quoted newlines are supported. Delimiter auto-detection and Excel workbook parsing are not supported. Export actual CSV text rather than renaming an XLSX file. Keep all files within 5 MiB, 50,000 rows, 80 columns and 1,000,000 cells each.

### Generic SKU + location

Baseline and current:

```csv
sku,location,on_hand
0001,North,10
0001,South,5
```

Count sheet:

```csv
sku,location,counted
0001,North,8
0001,South,5
```

The identity is the **exact tuple (sku, location)**. A SKU repeated at a different location is a different row. Leading zeros are preserved; case, whitespace and Unicode lookalikes are not silently merged. Duplicate exact rows are exceptions, never summed. The key must identify one sellable stock unit in a given warehouse (choose one SKU policy and unit of measure; do not mix variants, bins, batches, case/carton/each units or independent ledgers under one key).

### Shopify All states inventory CSV

This strict profile supports the location-row format in [Shopify's current inventory CSV documentation](https://help.shopify.com/en/manual/inventory-and-locations/setup/inventory-csv), using:

- `Handle`, `Option 1 Value`, `Option 2 Value`, `Option 3 Value`, `Location` as exact variant/location identity. The equivalent compact option header spellings are recognized when unambiguous.
- `On hand (current)` as the numeric on-hand ledger. `Not stocked` is its own state, not zero; a change between that state and a numeric balance requires review.
- `SKU` optional for evidence. It is **not** assumed globally unique and a changed value on an exact identity requires review.
- `On hand (new)` optional on baseline/current: nonempty values are flagged, because this workbench expects a fresh unedited snapshot rather than a proposed update.

All three option columns are required by this **conservative tool profile**, including blank unused columns, to avoid guessing omitted variation identities. Handle/first option/location must be present; unused optional options can be empty. The count file has the same identity columns plus `counted`, or uses the generated count template. Do not use the Available-only wide CSV; it is a different inventory quantity. Shopify's own current/new safety validation remains essential and is not bypassed or replaced.

The app does not claim store API access or importer compatibility, and deliberately never generates a merchant-platform import. It cannot verify what the merchant actually exported, dates, warehouse permissions or location names.

### Count sheet template

Load a valid baseline, then click **Download count template**. Fill only `counted`, leaving blank if an item wasn't counted; type `0` when a real count found no units. Preserve the `count_key` and hint columns. If hints are present, the importer checks their exact agreement with the encoded identity and baseline quantity, so an obvious sorted/pasted single-column mismatch is a review conflict. Moving a whole row or counting the wrong item can still produce a wrong observation.

Each key encodes the exact profile, item/location identity and baseline quantity. A different baseline quantity is flagged as stale; a different profile or malformed key is rejected. This is not a signed key or an authenticated timestamp. Identical baseline quantities cannot prove that two stocktakes are the same session. The template refuses duplicate, edited, unkeyed, invalid and lookalike baseline rows.

The template's display hints use the literal prefix `text:`, avoiding spreadsheet formula interpretation and automatic leading-zero conversion. They are not matching keys; `count_key` holds the exact encoded identity. For very large templates, split your baseline into consistent location batches.

## Reading the register

| Finding | Meaning |
| --- | --- |
| Identity review | Duplicate keys, case/spacing/Unicode lookalikes, edited ledger, changed Shopify SKU, or stale template. No numeric inference on uncertain identities. |
| Invalid quantity | Unsupported quantity, blank ledger value, decimal/scientific notation or negative count. |
| Ledger changed | Before and current ledger differ, including a transition from/to Not stocked. Recount or inspect movements; don't use a stale count. |
| Missing ledger | One or both ledger records absent. Absence is never converted to zero. |
| Not stocked | Both ledger records explicitly indicate no stocked numeric balance. |
| Not counted | No count row, or count explicitly blank. |
| Count discrepancy | Numeric before/current agree, but the physical count differs. This is still a review item, not a safe adjustment. |
| Three-way match | Observed numeric before, count and current agree. No verification of the count, chronology, scope or hidden movements is implied. |

`Ledger drift = current − baseline`; `count vs before = physical count − baseline`. Both use integer arithmetic and are descriptive, not an adjustment quantity. Fractional stock units, batch/serial detail and currency/valuation are outside scope. The location summary counts item/location rows, not totals of incompatible units.

If an unkeyed source row cannot be matched, the report labels identity coverage incomplete and provides line-level reasons. A matched row does not establish complete inventory or correct stock balances.

## Privacy and exports

- Files are processed locally in memory. No network request, analytics, remote service, cookie or app persistence. The browser itself may retain form/session history or download files; use a trusted environment and clear inputs when done.
- JSON includes exact identifiers, raw quantity literals, and optional SKU evidence, but excludes unrelated columns and original file names. It is a review artifact, not a cryptographically tamper-proof audit log.
- Review CSV uses explicit text display prefixes for user-provided identity labels, ordinary RFC-style quoting, a non-import schema and a review-only purpose column. Incomplete coverage and unkeyed source rows remain visible. Never import it into a shop or convert it into a platform update without independently verifying every row.
- No actual transaction, payment, API credential, customer record or user/private sample is needed. The sample data is entirely fictional.

Read [data and safety model](docs/CONTRACT.md) and [SECURITY](SECURITY.md). [Public need and alternatives](docs/RESEARCH.md) explains why this specific three-way view is useful alongside existing tools.

## Demo files and tests

The original v0.1 `examples/` dataset contains synthetic [before](examples/baseline.csv), [count](examples/count.csv), [after](examples/current.csv) files and the actual [JSON report](examples/review.json). [Count template example](examples/count-template.csv). [Dark/mobile screenshot](docs/v02-mobile-dark.png).

The static app has no runtime dependencies. Development uses Node 20+ and an exact Playwright dev dependency:

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
```

For an already installed browser binary, set `STOCKTAKE_CHROMIUM` to its absolute path. Core-only tests do not need Playwright: `npm run test:core`. Screenshots use `node tests/capture-demo.cjs`. Remote CI has not yet been run.

Verified on actual Linux Chrome for Testing 151.0.7922.34, including file inputs, downloaded JSON/CSV, stale template handling, malformed UTF-8, synthetic hostile markup and mobile layout. Firefox, Safari, physical mobile, live Shopify exports/imports and real merchant workflows have not been tested. Evidence is software-fixture testing, not a measured accuracy claim on real operations.

MIT. See [LICENSE](LICENSE). [Changelog](CHANGELOG.md).
