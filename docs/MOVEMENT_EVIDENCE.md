# Movement evidence contract (v0.2)

This optional layer explains whether a supplied, scoped **signed on-hand movement log** can arithmetically reproduce two ledger observations. It does not implement an inventory ledger database, authenticate data, import from a merchant API, infer physical events, produce a stock adjustment, or certify business records.

## Required observation basis

Use the v0.1 three-snapshot files with the same exact item identity, location, whole-unit measure and on-hand quantity basis. Supply the actual baseline and current observation times, known UTC offsets, and optionally the actual `count_at` in each count row (including token-based count templates). If you do not know the count time, leave it blank. Do not guess.

Each movement row must describe an actual signed change in the same on-hand basis, not an order/customer record, availability reservation, event that sets an absolute balance, monetary valuation, or manufacturing recipe. System exports differ; normalize a trusted, correctly scoped dataset yourself. No native Shopify/Odoo/ERPNext/Medusa transaction-import adapter or live API integration is implemented.

### Movement CSV

Generic exact identity: `sku,location`. Shopify profile: the complete existing variant/location columns (all three option value columns, unused options blank). Other mandatory headers:

| Column | Contract |
| --- | --- |
| event_id | Opaque per-row ASCII identifier, 1–160 characters. Must be unique across the source; case-equivalent repetition is held, never silently deduplicated. |
| effective_at | Actual effective timestamp of the signed stock change. |
| recorded_at | When that movement was recorded into the source ledger. Not the file export time. |
| kind | receipt (+), return (+), shipment (−), adjustment (+ or −), or transfer. |
| delta | Nonzero signed whole units; absolute value at most 1,000,000,000. No decimal/scientific notation or absolute set quantity. |
| transfer_id | Optional except on transfer rows, where it is required. Pair-specific opaque ASCII ID, not an order/customer identifier. |

Timestamp format: `YYYY-MM-DDTHH:MM:SS[.sss]Z` or explicit known `±HH:MM` offset. No browser-local timezone parsing, unknown `-00:00`, impossible calendar dates, leap-second guessing or future normalization. Range 1900–2200, offsets through ±14:00, up to milliseconds. A whole movement set shares the original CSV bounds. Additional columns are not retained.

An **atomic transfer** is explicitly two rows with distinct globally unique event IDs and one pair ID. A valid pair has exactly the same item identity excluding location, two distinct exact locations, opposite equal deltas, equal effective instant (including offset-equivalent forms), compatible time scope, and both snapshot keys usable. No inferred balancing leg, partial/in-transit or asynchronously received transfer is accepted as a matched pair. A multi-item business transfer uses a separate pair ID for each item. If either leg fails these checks or has unresolved event evidence, both are held.

## Chronology and evidence

Let B and N be valid, explicitly supplied baseline/current observation times, B < N. A movement contributes only if both effective and recorded time strictly fall inside (B,N), with recorded ≥ effective. Both timestamps strictly earlier than B or strictly later than N are outside the window, displayed separately. Equality to B or N is held because snapshot inclusion order is not independently known. A backdated movement effective before B but recorded after B, an in-window movement recorded after N, a future-posted or cross-boundary entry is held, not incorporated by guessing.

For each exact key, if baseline/current are numeric and identity and movement records are usable:

```
logged_net = sum(supplied eligible signed deltas)
replay_end = baseline_on_hand + logged_net
residual = observed_current_on_hand - replay_end
```

If residual ≠ 0, label **Unexplained drift**, withhold count-time reconstruction. If no eligible movement rows were supplied and residual = 0, label **No in-window movement rows**. A same-quantity ledger and no supplied events do not establish zero true movement.

If residual = 0 and eligible events exist, reconstruct at a count time T only when a numeric count is present, B ≤ T ≤ N, T has a valid known offset, no event effective or recorded time equals T, and no eligible event crosses T through delayed recording (effective < T < recorded). Split eligible deltas by effective time before/after T:

```
pre_count_net = sum(eligible deltas effective before T)
reconstructed_at_count = baseline_on_hand + pre_count_net
timed_count_variance = physical_count - reconstructed_at_count
post_count_net = logged_net - pre_count_net
```

Otherwise display **Ledger aligns · count timing unresolved**, with full-window arithmetic only. A tied count time, unknown timestamp, or recording across the count point cannot prove a time-specific ledger quantity.

**Arithmetic aligns** means the supplied deltas add up to the observed new ledger (and the count split is usable). It is not evidence that all relevant movements were supplied, physical counting was correct, every movement was valid, or recording chronology is complete. Missing compensating events can cancel exactly. The original v0.1 finding is unchanged, including Ledger changed. No recommended adjustment quantity is generated.

Each row's event list is ordered by effective instant and source line for readability, not to establish ordering of simultaneous events. Evidence includes precise original line numbers and selected raw literals. An unkeyed source row in either the snapshots or movements holds all keys, since its identity cannot be attributed. A keyed malformed/duplicate/lookalike entry holds its exact key (and transfer counterpart if applicable). Movement-only keys are held; there is no lookup into another warehouse or merging of visually similar keys.

## Review and privacy

The movement evidence export is separate JSON (`schemaVersion: 1`, `kind: movement-evidence-review`), containing the supplied timestamp strings, profile, source coverage, per-key descriptive arithmetic and issues, source line references and scoped movement rows. It is not a signed audit log. There is no movement CSV export, no adjustment/merchant import format and no stock-mutating call.

Use opaque event/pair IDs and scoped inventory data; do not provide orders, customers, addresses, employee details, or secrets. Names, times, raw quantity literals and opaque identifiers can appear in downloaded evidence. File contents and reports are in-memory, and untrusted markup is text, not HTML. The older review CSV retains its literal text-label protection; timed count templates retain exact token/hint validation.

The fictional movement lab demonstrates the distinction: before 10, physical count 8 at 10:05, current 7. A documented −2 before count and −1 after count reproduces the current ledger and indicates zero timed variance, while the original three-way finding remains a changed ledger. A separate key with missing movements has residual −2 and no timed result. Other fixtures demonstrate transfer ambiguity, duplicate event IDs, a count-time tie and a backdated record.
