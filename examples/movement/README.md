# Fictional movement evidence lab

Use Generic SKU + location mode with the three stock snapshots in this directory, then replay `movements.csv` with these timestamps:

- Baseline: `2026-01-15T10:00:00Z`
- Current: `2026-01-15T10:10:00Z`

Each physical count row has `count_at`. All IDs, stock quantities and movement events are synthetic. The supplied movements deliberately include a missing transfer leg, duplicate ID, same-time count, a backdated record and an unexplained drift. The expected review is `evidence-review.json`, generated from the actual engine. The original three-way report remains an independent observation. Never use this fixture as a real inventory import.
