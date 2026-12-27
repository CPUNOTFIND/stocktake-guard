# Changelog

## 0.2.0

- Optional movement evidence replay over the existing three-snapshot workflow, using explicit observation timestamps, per-row count time, signed on-hand movement deltas and unique row event IDs.
- Distinct effective and recorded timestamps, conservative snapshot/count-boundary timing, duplicate/lookalike rejection, atomic transfer pair checks and unexplained residual. Holds remain review-only; never creates a store adjustment or import file.
- Separate exact movement evidence JSON with event/source rows. Timed count template, original v0.1 count template unchanged.
- Interactive fictional movement lab, explicit local/sample separation, and mobile quick-jump/focus controls.
- New synthetic examples, testing and security contract. The original comparison schema and behavior remain compatible.

## 0.1.0

Original offline three-snapshot inventory comparison with exact SKU/location and strict Shopify All states identities, review-only outputs, and count-key templates.
