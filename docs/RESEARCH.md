# Why a three-snapshot review?

Real developer and operator reports demonstrate that reconciliation is more than subtracting two stock lists. These are public historical/current signals, not a claim that the latest release of each linked product remains broken.

| Public signal | Product implication |
| --- | --- |
| [Odoo #42997](https://github.com/odoo/odoo/issues/42997) | Reported theoretical quantity changing while physical counting is underway. Distinguish before-count from fresh ledger balances. |
| [Odoo #146595](https://github.com/odoo/odoo/issues/146595) | Reported set-count versus increment behavior during import. Never interpret descriptive variance as an adjustment command. |
| [WooCommerce #36618](https://github.com/woocommerce/woocommerce/issues/36618) | Reported skipped records in SKU/Stock update and requested visibility into skipped items. Keep missing/invalid/duplicate identities explicit and auditable. |
| [ERPNext #59468](https://github.com/frappe/erpnext/issues/59468) | Reported zero reconciliation omitted from closing stock, highlighting that zero is an explicit stock value, not missing data. |
| [Medusa #17215](https://github.com/medusajs/medusa/issues/17215) | Reported reservation movement between locations leaving stale reserved units. Never match across warehouse boundaries by SKU alone. |

[Shopify's current official All states inventory CSV guide](https://help.shopify.com/en/manual/inventory-and-locations/setup/inventory-csv) distinguishes on-hand versus available stock and before/current versus proposed quantities. Its [inventory CSV workflow update](https://changelog.shopify.com/posts/prevent-accidental-inventory-overwrites-with-improved-csv-workflow) explicitly addresses stale overwrite risk. Stocktake Guard complements these protections by helping a merchant review three independently observed CSVs without issuing any platform action.

Related tools:

- [Stocktake Delta](https://charlyprince.itch.io/stocktake-delta) compares two CSVs offline; [EasyVentory stocktake analyzer](https://easyventory.app/stocktake-analyzer) offers two-list discrepancy reporting. They cover useful adjacent workflows.
- [Stockbridge Reconciler](https://github.com/Mathewmn/stockbridge-reconciler) demonstrates a SQLite movement ledger and count reconciliation. Full warehouse systems such as [PolyWMS](https://github.com/Ic0u/PolyWMS) manage stock operations and histories rather than just a pre-review.
- [Shopify CSV Change Guard](https://github.com/sticattox/shopify-csv-change-guard) compares product edits before import; [feedlint-gmc](https://github.com/aamirtechs/feedlint-gmc) validates Merchant Center feeds. These are different CSV types and validation scopes.

The intended niche is a **read-only triple check across existing stock snapshots**, highlighting concurrent ledger changes, absence versus zero, and exact location identity with source lines. It does not claim to invent reconciliation, outperform all alternatives, or implement an ERP. It is independently implemented with original synthetic examples, and no code was copied from the linked projects.

Technical references: [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180), [OWASP CSV injection](https://owasp.org/www-community/attacks/CSV_Injection), [Playwright v1.62.1](https://github.com/microsoft/playwright/releases/tag/v1.62.1) (development only).
