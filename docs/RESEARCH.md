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

## v0.2: movement timing and evidence completeness

More recent public cases motivate an optional replay layer, not repairs to upstream systems:

- [WooCommerce #72359](https://github.com/woocommerce/woocommerce/issues/72359) reports duplicate restocking when a refund is deleted and repeated; [#70018](https://github.com/woocommerce/woocommerce/issues/70018) reports late payment after stock release. A sequence of events can change stock even when a snapshot alone is plausible.
- [ERPNext #51562](https://github.com/frappe/erpnext/issues/51562) describes same item/warehouse transactions whose posting and creation order differ; [#56950](https://github.com/frappe/erpnext/issues/56950) discusses missing stock ledger entries during a backdated repost. Distinguish effective from recorded time, and report unexplained residual without guessing the omitted event.
- [Medusa #17215](https://github.com/medusajs/medusa/issues/17215) describes a reservation moved to another location leaving stale quantities. **Reservations are not on-hand movements**; the new tool refuses that basis rather than attempting to apply it.

Official sources: [Odoo inventory adjustments](https://www.odoo.com/documentation/16.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html) explains that moves can occur between actual count and adjustment; [ERPNext stock reconciliation](https://docs.frappe.io/erpnext/stock-reconciliation), [stock ledger report](https://docs.frappe.io/erpnext/stock-ledger), and [reconciliation difference explanation](https://docs.frappe.io/erpnext/why-does-my-stock-reconciliation-show-a-wrong-difference-amount-or-not-match-the-general-ledger) describe actual ledger operations and absolute reconciliation balances that are not interchangeable with delta events. These systems have genuine in-system stock ledger/adjustment/repost capabilities; the v0.2 tool is deliberately a local, read-only evidence microscope over normalized observations. It does not claim equivalent or generic import functionality.

The differentiated enhancement is a bounded replay with distinct physical count timing, effective/recorded timestamps, exact warehouse identity, atomic transfer pair verification, duplicate ID rejection, boundary holds and an explicit unexplained residual. A balanced supplied log is mathematical consistency, not log-completeness proof. This is a modest improvement to the existing maintained product rather than an unrelated new repository.
