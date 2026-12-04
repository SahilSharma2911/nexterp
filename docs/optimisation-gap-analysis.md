# Integrated ERP — Optimisation Gap Analysis

**Scope:** Stock · Manufacturing · Stock Trade
**Against:** *Seeka Motors Integrated ERP PRD — Stock, Manufacturing, Stock Trade v1.0* (2 Dec 2026)
**Method:** Read-only, map-before-build. Every PRD requirement was traced to the actual Prisma model / service / API route and graded. **No migrations were run and no code was changed to produce this document.**
**Date:** 2 Dec 2026

## Legend

| Grade | Meaning |
|---|---|
| **Existing** | Implemented and matches the PRD intent. |
| **Partial** | Present but incomplete or missing sub-requirements. |
| **Missing** | Not implemented. |
| **Change-Required** | Implemented differently from the PRD in a way that is wrong/risky and should change. |

The PRD is explicit (§21): *the product is already built and entering production — prioritise correctness and integration over feature count; do not rebuild working modules; do not run destructive migrations until current data is reviewed.* This analysis follows that order: **P0 = correctness/integrity/safety, P1 = integration/traceability/planning, P2 = masters/scale/advanced.** Almost every recommendation below is **additive** (new fields/tables/guards); the one exception that needs a careful migration (quantity `Float → Decimal`) is flagged.

---

## Executive summary — the load-bearing gaps

**What is genuinely strong today** (keep, don't touch): a single stock-posting path (`postStockLedger`) that every flow routes through; atomic `$transaction` posting across services; immutable ledger with compensating-entry reversals; one reused `Item` identity across modules (no per-warehouse/supplier/dealer duplicates); approval + revision history on PO; reservation model that moves *available* not *on-hand*; **global authentication + coarse per-area write authorization enforced centrally in `proxy.ts`** for every `/api/*` mutating request.

**The highest-impact gaps, by severity:**

1. **Posting concurrency (P0).** The reserve path is concurrency-safe (atomic conditional `UPDATE`), but the **issue/receipt path in `postStockLedger` is a read-modify-write on `Bin` with no row lock / `SELECT … FOR UPDATE`** — concurrent postings can race the balance. Pair with **no idempotency keys** anywhere, so a retried `submit`/`post`/`reserve` POST re-posts.
2. **Receipt / dispatch integrity guards missing (P0).** Purchase Receipt does **not** block posting against a **cancelled PO**, has **no over-receipt cap/tolerance**, and **silently skips** batch/serial capture when the tracked field is blank. Delivery Note has **no over-dispatch guard** (can deliver beyond approved SO qty) and dispatches serials **FIFO rather than by the exact VIN** typed on the line.
3. **Stock statuses are not first-class (P0/P1).** Quality-Inspection / Blocked / Damaged / In-Transit / WIP / Scrap are approximated by separate warehouses + a batch-quality enum, not a `stockStatus` dimension on ledger/bin. Consequence: the **reserve availability check counts same-warehouse blocked/damaged/QI stock as available** (the issue path correctly excludes it — they're inconsistent).
4. **Material-planning netting is the wrong equation (P1).** It computes `required − (on-hand − reserved)` only — **no scrap factor, no open-PO/expected-receipt supply, no required-by date, no existing-demand term** (§9.3). It is centralised in one function (good) but incomplete, and planning runs are **never persisted** (no audit snapshot).
5. **Serial genealogy does not exist (P1).** Work-order finish never creates a Vehicle/VIN or captures installed component serials; `Vehicle` holds free-text `motorSerial`/`batterySerial` with **no relational link** to `WorkOrder`/`SerialNo`. The receipt→WO→VIN→delivery chain (§13.3) cannot be queried.
6. **Item governance thin (P1).** No **operational type** (RawMaterial/Component/…/FinishedGood) distinct from **commercial category**; no **allowed-use flags** (canPurchase/manufacture/sell/consume, canBeBomComponent/output); no lifecycle (Draft/Active/Inactive); no **UOM master/conversions** (UOM is free text everywhere). Posting-time immutability of code/UOM/tracking policy is unguarded.
7. **Separation-of-duties, not basic auth (P1).** AuthN + coarse area write-gate exist in `proxy.ts`. What's missing is **maker-checker**: approve endpoints only require area-write — no *approver ≠ creator*, no enforced value threshold, no field-level restriction of PAN/bank from ordinary users, no warehouse/plant scoping. (The granular ~14-role matrix is the intentionally-paused **B6**.)
8. **Decimal-safety (P0/P1).** Quantity fields are `Float` with JS-`Number` arithmetic in posting/planning/valuation — violates the PRD's decimal-safe rule and risks drift. This is the one change needing a careful (non-destructive) migration.
9. **Work-order issue ≡ consumption (P1).** `WorkOrderItem` has only required/consumed/reserved — issuing immediately books consumption; there is **no issued/returned/scrap/variance** and no way to return unused material.
10. **No transactional outbox / integration events (P1).** None of the §16.5 events exist; cross-module propagation is implicit, not reliable/replayable.

The detailed per-area matrices follow.

---

## 1. Shared Masters & Item Master

**Top gaps:** no Operational Item Type (type is conflated into the free-text `itemGroup` that only holds the *commercial* category); no allowed-use flags; no Purchase/Sales UOM + conversions (UOM is free text); no lifecycle state (only a `disabled` boolean); UOM / Item-Category / Vehicle-Model / Company-Plant masters absent; no Manufacturer / Safety-Stock / Lead-Time / warehouse-specific replenishment; only one `imageUrl` (no datasheet/drawing).

| # | PRD requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1a | Item Code unique, immutable after first transaction | Partial | `Item.itemCode @unique`; `lib/services/items.ts` create/update | Uniqueness + auto-gen exist, but update lets the code change anytime with only a dup check — no "has posted transactions → immutable" guard. |
| 1b | Item Name (required, searchable) | Existing | `Item.itemName`; validated + searched in `items.ts` | Meets requirement. |
| 1c | Operational Item Type (9-value enum) | Missing | No field on `Item`; `features/items/item-groups.ts` only Spare Part/Accessory/General | Add `operationalType` enum distinct from category. |
| 1d | Commercial Category, separate from operational type | Change-Required | `Item.itemGroup` free text conflates both | Split into `commercialCategory` + the new operational type; migrate values. |
| 1e | Stock UOM (base) | Existing | `Item.stockUom` (free text) | Present (see 3a — no UOM master). |
| 1f | Purchase/Sales UOM + conversions | Missing | only `stockUom` | Add alternate UOMs + conversion model. |
| 1g | Maintain-Stock flag | Existing | `Item.isStockItem` | Meets requirement. |
| 1h | Batch Tracking flag | Existing | `Item.hasBatchNo` + `Batch` model | Meets requirement. |
| 1i | Serial Tracking flag | Existing | `Item.hasSerialNo` + `SerialNo` model | Meets requirement. |
| 1j | Allowed-use flags (Purchase/Manufacture/Sell/Consume) | Missing | not on `Item` | Add four booleans; enforce in PO/WO/SO/consume pickers. |
| 1k | Can-be-BOM-Component / BOM-Output flags | Missing | BOM links unguarded | Add flags; today any item can be component or output. |
| 1l | Brand / Manufacturer / HSN / Tax | Partial | `Item.brand`, `Item.taxCode` | **Manufacturer** missing. |
| 1m | Valuation / Standard Selling Rate | Existing | `Item.valuationRate`, `Item.salesRate` | Meets requirement. |
| 1n | Default Warehouse / Bin | Existing | `Item.defaultWarehouseId`, `Item.storageBinId` | Present. |
| 1o | Reorder / Safety Stock / Lead Time (warehouse-specific) | Partial | `Item.reorderLevel` (single global) | Safety-stock & lead-time missing; not warehouse-specific. |
| 1p | Technical attributes by item family | Partial | `ItemSpecification`, `ItemVariantAttribute` (free key/value) | No family-driven attribute template / typed/mandatory attributes. |
| 1q | Image / Datasheet / Drawing attachments | Partial | `Item.imageUrl` only | No datasheet/drawing; no access control. |
| 2a | Draft/Active/Inactive lifecycle | Missing | only `Item.disabled` | Add `status` enum; block Draft/Inactive in posted-doc pickers. |
| 2b | Posted-transaction items can't be hard-deleted | Partial | delete relies on catching FK error | Make the guard explicit. |
| 2c | UOM/batch/serial/type change after txns → controlled migration + audit | Missing | update overwrites freely | Add guard + migration path + audit. |
| 2d | No duplicate item per warehouse/supplier/batch/dealer | Existing | single `Item` reused via loose refs | Matches §4.4. |
| 3a | UOM master + conversions | Missing | no `Uom` model; free text in Item/BOM/PR/DN/PO | Create UOM master + conversions; replace strings with FKs. |
| 3b | Item Category/Group master | Missing | `Item.itemGroup` free text | Create category/group master. |
| 3c | Vehicle Model/Variant master | Missing | `Vehicle.model`/`variant` free text | Create model/variant masters. |
| 3d | Company / Plant / Cost-Centre | Missing | none | Add if multi-company/plant in scope (P2). |

## 2. Stock — Transactions, Ledger & Reservations

**Top gaps:** stock statuses not a first-class dimension on `StockLedgerEntry`/`Bin`; no idempotency keys; no transactional outbox; reserve-path availability ignores blocked/damaged/QI in the same warehouse; single-stage transfers only (no source→transit→destination); `StockLedgerEntry.serialNos` defined but never written (ledger can't reconstruct serial movement).

| # | PRD requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | §5.2 Stock statuses first-class (Available/QI/Blocked/Damaged/In-Transit/WIP/Scrap) | Change-Required | no status field on `StockLedgerEntry`/`Bin`; `BatchQuality` enum + separate `quarantineWarehouseId` | Add a `stockStatus` dimension to SLE/Bin so held/damaged/WIP/scrap/in-transit are tracked and feed availability. |
| 2 | §5.3 Every physical change is a posted stock txn | Existing | `lib/stock-ledger.ts` `postStockLedger`; all flows route through it | Solid. |
| 3 | §5.3 Receipt in / WO issue out / FG in / delivery out | Existing | receipt, work-order, delivery-note, stock-entry services | Covered. |
| 4 | §5.3 Reservation changes available, not on-hand | Existing | `reservations.ts` increments `Bin.reservedQty` only | Correct. |
| 5 | §5.3 Transfer source→dest, or two-stage via transit | Partial | `MATERIAL_TRANSFER` posts out+in one txn; "Transit" only free-text warehouse kind | Add transit intermediate + "receive at destination" for inter-site. |
| 6 | §5.3 Immutable ledger; corrections via reversals | Existing | append-only + `isCancelled`; cancel posts inverse SLEs | Compensating-entry pattern present. |
| 7 | §5.3 Balance is rebuildable projection | Partial | `Bin` is incremental cache; no recompute routine | Add `rebuildBin(item,warehouse)` from SLEs + active reservations for repair/recon. |
| 8 | §5.4 Available-to-reserve excludes blocked/damaged/scrap/QI | Change-Required | reserve uses `actualQty − reservedQty` with no status filter; issue path *does* exclude held batches | Make availability status-aware on the reserve path (match the issue path). |
| 9 | §5.5 Validate item/UOM/warehouse/stock-status/batch-serial pre-post | Partial | item presence, qty>0, warehouse-by-purpose; no item-status/UOM/stock-status checks | Add item-status, UOM, and stock-status validations. |
| 10 | §5.5 Prevent issue beyond available; configurable negative-stock | Partial | `allowNegative` is a per-call param, not a stored policy | Store negative-stock policy per warehouse/item. |
| 11 | §16.4 Atomic (doc+ledger+balance commit together) | Existing | `prisma.$transaction` across submit/reserve | Correct. |
| 12 | §5.5/§16.4 Idempotency keys for retries | Missing | no key handling/column | Add idempotency-key table + wrapper on mutating stock endpoints. |
| 13 | §16.4 Concurrency-safe balance/reservation | Partial | reserve is atomic conditional UPDATE; **issue/receipt path is read-modify-write on `Bin` with no lock** | Add row locking / atomic conditional update to `postStockLedger`. |
| 14 | §5.5 Record source doc type+id+line on every movement | Existing | `voucherType/voucherNo/voucherDetailId` set on every post | Covered. |
| 15 | §16.4 Transactional outbox for events | Missing | no outbox model / emission | Add `Outbox` written in the posting txn + dispatcher. |
| 16 | §5.1 Submodules present | Partial | all present except a dedicated **Low Stock Alerts** service/record | Add reorder levels + alert generation. |

> Ledger note: `StockLedgerEntry.serialNos` exists but `postStockLedger` never populates it; serial traceability lives only on the `SerialNo` row — the ledger alone can't reconstruct serial movement.

## 3. Stock Trade — Suppliers, Purchase Orders & Receipts

**Top gaps:** Supplier master missing banking fields, Supplier Type, Display Name, Registration Type; no duplicate GSTIN/PAN check; no maker-checker submit / bank-tax-change reapproval; receipt doesn't block a cancelled PO, has no over-receipt tolerance, and silently skips missing serials; PO/receipt services don't re-check supplier-active / item-purchasable server-side; supplier-item has no MOQ / auto last-rate; shortage→PO-draft handoff not wired.

| # | PRD requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | Supplier identity: code, legal name, display name, Supplier Type | Partial | `Supplier` code/name/category | Add `displayName`, `supplierType` enum; `category` is free text, not Supplier Type. |
| 2 | Tax/legal: GSTIN, PAN (restricted), Registration Type, address | Partial | `gstin`,`pan`,address | No format validation; no Registration Type; PAN not role-restricted. |
| 3 | Banking (restricted + audit) | Missing | only `bankVerified` bool | Add bank fields with restricted access + change audit. |
| 4 | Contacts (primary + accounts) | Partial | single contact | No accounts/finance contact. |
| 5 | Commercial: payment terms, currency, credit limit | Partial | terms/creditDays/creditLimit | **No currency**; credit limit not referenced in PO. |
| 6 | Procurement: supplier item code, last rate, lead time, MOQ, preferred | Partial | `SupplierItem` (sku/lead/price/preferred) | **No MOQ**; `purchasePrice` not auto last-rate. |
| 7 | Documents with type + audit | Partial | `SupplierDocument` | No download access control; hard delete, no audit. |
| 8 | Status Active/Inactive/On-Hold; no use without override | Partial | `PartyApprovalStatus` + `disabled`; UI-only filter | PO service never re-checks; no override path. |
| 9 | Duplicate GSTIN/PAN check | Missing | only name dedup | Add GSTIN/PAN duplicate detection. |
| 10 | Maker-checker approval (submit→approve) | Partial | approve/reject exist; no PENDING/submit; no approver≠creator | Add submit state + separation-of-duties. |
| 11 | Supplier-item mapping (SKU/last rate/lead/MOQ) | Partial | `SupplierItem` | MOQ missing; last-rate not auto-maintained. |
| 12 | Bank/tax change → audit + reapproval | Missing | update writes freely | Add audit + reapproval trigger. |
| 13 | PO fields (header/commercial/line/tracking/refs) | Partial | `PurchaseOrder`/`Item` | Missing currency, contact, billing/shipping, freight, line discount, per-line tax/UOM/expected-date/dest-warehouse, inspection flag. |
| 14 | Server-side decimal-safe totals, line discount + taxes | Partial | server-side `round2` | JS `number` not Decimal; no line discount; single header tax only. |
| 15 | PO workflow (Draft/Pending/Approved/Sent/Partial/Full/Closed/Cancelled) | Partial | two enums approximate it | **No "Sent" state**; "Closed" folded into COMPLETED. |
| 16 | Active purchasable item only | Missing | only presence+qty check | No `isPurchasable` flag; never queried. |
| 17 | Supplier active/not-on-hold at PO time | Missing | no supplier lookup at create/approve | Enforce server-side (with override). |
| 18 | PO number unique per company/FY | Partial | `count()`-based, race-prone, year only | Use a sequence; add company/FY segment. |
| 19 | Approval thresholds by value/category/supplier/budget | Partial | hard-coded `PO_FINANCE_THRESHOLD`, advisory | Make configurable + enforce; add dimensions. |
| 20 | Partial receipts; received ≤ open unless tolerance | Missing | `receivedQty` incremented with **no cap** | Add open-qty validation + configurable over-receipt tolerance. |
| 21 | Amendment → revision + reapproval on material change | Partial | `PurchaseOrderRevision` snapshots, version bump | Revision doesn't re-trigger approval; blocked once any goods received. |
| 22 | PO = expected supply only after approved/sent | Existing | reserve ordered qty on approve | Matches intent. |
| 23 | Cancel/close preserves received qty, prevents further receipt | Partial | cancel blocked if any received | Allow cancel-with-reason preserving received; capture reason. |
| 24 | Purchase Receipt fields | Partial | qty/orderedQty/rejected/quarantine/damaged/returned/batch/serials/bin | Missing challan, invoice/e-way-bill, receiver, accepted-vs-current split, inspection status/cert fields. |
| 25 | Open PO → Receive loads open qty | Partial | `purchaseOrderPrefill` remaining | No "Sent" gating (no Sent state). |
| 26 | No post against cancelled PO | Missing | submit never checks `po.status !== CANCELLED` | Add explicit cancelled-PO guard. |
| 27 | Qty positive, normalized to stock UOM | Partial | qty>0; UOM free text, not converted | Add UOM normalization to item `stockUom`. |
| 28 | Required batch/serial captured before post | Partial | only captured `if` field present | **Silently skips** when blank — hard-fail if tracked + missing. |
| 29 | Serial count matches qty, unique | Existing | `receiveSerials` enforces count+uniqueness | Correct when serials supplied (see 28). |
| 30 | Rejected qty not available (quarantine) | Existing | quarantine to separate warehouse; rejected unstocked | Matches intent. |
| 31 | Partial receipt leaves PO open | Existing | stays `TO_FULFILL` until all received | Correct. |
| 32 | Posting atomic + idempotent | Partial | atomic yes; idempotent no (status read-then-write) | Add lock / idempotency key. |
| 33 | Supplier return = linked return, not delete | Existing | `returnPurchaseReceiptItems` issues out, re-opens PO | Correct. |
| 34 | Shortage → suggestion → PO draft (no silent auto-approve) | Partial | planning is report-only | Wire shortage → PO-draft handoff. |

> Dead code: `actions/purchase-order.ts` / `actions/purchase-receipt.ts` are legacy (not imported by any route). Remove to avoid confusion; the live code is `lib/services/*`.

## 4. Stock Trade — Customers, Sales Orders & Delivery Notes

**Top gaps:** no GSTIN/PAN format validation and **no `pan` field** on Customer; serialized dispatch picks oldest serial by qty, not the exact VIN typed on the line; no over-delivery guard; SO/DN never re-check customer status or an allowed-for-sale flag (neither exists); no field-level RBAC on PAN/docs; Customer missing Customer-Type enum / billing-vs-shipping / currency / dealer warehouse+owner.

| # | PRD requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | Identity: code, legal+display name, Customer Type enum, active | Partial | `Customer` code/name/`classification` free text | Add typed `customerType` (Dealer/Distributor/Retail/Fleet/Other); split legal/display. |
| 2 | Tax: GSTIN, **PAN**, registration type, billing+shipping | Partial | `gstin` + single address | No `pan`, no registration type, no billing/shipping split. |
| 3 | Contacts (primary + accounts) | Partial | single contact | No accounts contact. |
| 4 | Commercial: terms, credit limit, price list, currency, discount, tax treatment | Partial | terms/credit/priceList/discountPct | No currency, no tax treatment. |
| 5 | Dealer-specific: Dealer ID ref, territory, warehouse, sales owner, delivery instructions | Partial | `dealerId` FK + `territory` | Links DMS `Dealer` (no dup). Missing dealer warehouse/owner/instructions. |
| 6 | Documents | Existing | `CustomerDocument` + routes | Works; no access control (see 9). |
| 7 | Controls: credit hold, order hold, blocked, approval, audit | Partial | approval + `SUSPENDED` | No distinct creditHold/orderHold/blocked flags. |
| 8 | §6.4 Shared Party (supplier & customer) | Change-Required | separate `Customer`/`Supplier`, no shared Party | Duplicate legal identity — add shared Party link/cross-ref. |
| 9 | §6.5 Restrict PAN/bank/docs from ordinary users | Missing | no field-level RBAC | Add field-level restriction. |
| 10 | §6.5 Unique code | Existing | name `@unique`; code via sequence | Minor: `code` not DB-unique. |
| 11 | §6.5 GSTIN/PAN format validated when supplied | Missing | `optStr`, no regex | Add optional format validation. |
| 12 | §6.5 Inactive/on-hold not selectable without override | Partial | picker filters; services don't re-validate; no override | Add server-side status check + override. |
| 13 | §12.4 Credit/hold configurable | Partial | per-customer limit + Finance override | Non-credit holds not configurable. |
| 14 | §12.2 SO fields | Partial | `SalesOrder`/`Item` | Missing addresses, salesperson, currency, per-line UOM/warehouse/req-date, batch/serial, refs. |
| 15 | §12.4 SO doesn't reduce on-hand; reservation reduces available | Existing | approve → `adjustBinReservation` | Correct. |
| 16 | §12.2 Available/Reserved/Backorder shown separately | Partial | backorder captured | Add available/reserved per line to detail. |
| 17 | §12.4 Partial fulfilment via multiple DNs | Existing | `salesOrderId`; completes only when all delivered | Works. |
| 18 | §12.4 No dispatch beyond approved qty | Missing | submit posts `qty` with no SO-remaining check | Add server-side over-dispatch guard/override. |
| 19 | §12.4 Allowed-for-sale flag | Missing | no sellable flag on `Item` | Add + enforce in SO/DN. |
| 20 | §12.7 Dispatch by exact VIN/serial | Change-Required | DN `vin` free text; `consumeSerials` FIFO by qty | Enforce exact-serial selection/match. |
| 21 | §12.5 DN fields (ordered/prev/current/remaining/source bin) | Partial | line stores only `qty` | Persist ordered/remaining/source-bin; ship-to address field. |
| 22 | §12.6 Posting reduces stock, draft doesn't | Existing | only submit posts | Correct. |
| 23 | §12.7 Cancel after posting = reversal | Existing | `cancelDeliveryNote` reverses, restores serials | Correct. |
| 24 | §12.7 Partial dispatch leaves order open | Existing | SO stays open until all delivered | Correct. |
| 25 | §12.7 Dealer receipt confirmation separate | Existing | `deliveryStatus` lifecycle + `confirmDeliveryReceipt` | Works. |
| 26 | §12.5 DN references SO or authorized direct delivery | Partial | direct DN allowed, no gate | Add authorized-direct-delivery control. |

## 5. Manufacturing — BOM & Material Planning

**Top gaps:** the netting formula omits scrap, open-PO supply, required-by date and existing-demand (only `required − (on-hand − reserved)`); scrap/yield absent from model+form+calc; most BOM header/line fields missing (effective dates, plant, routing, per-line scrap/issue-warehouse/operation/optional); no "active manufacturable" / "allowed component" gate; circular-dependency only caught as a depth>20 error at approval.

| # | PRD requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | §8.2 BOM header (number/name/version/output/status/approvedBy) | Partial | `Bom` fields | No distinct Name; no `createdBy`. |
| 2 | §8.2 Effective From/To, Plant/Site, Routing/Work-Centre | Missing | none on `Bom` | Add validity window + plant/routing. |
| 3 | §8.2 Finished Item active-manufacturable | Change-Required | only existence checked; no `isManufacturable` | Add flag; validate it + `!disabled`. |
| 4 | §8.3 Component fields (item/qty/uom/alternative/notes) | Partial | `BomItem` + `BomAlternative` | No per-line Notes; UOM not selectable/convertible. |
| 5 | §8.3 Per-line Scrap Factor, Issue Warehouse, Operation, Optional | Missing | none on `BomItem` | Add columns + form fields (scrap feeds §9.3). |
| 6 | §8.5 Component status/UOM validation; active only | Change-Required | `validate` only self-ref; components fetched unfiltered | Reject disabled/non-permitted components. |
| 7 | §8.5 Circular-dependency prevention | Partial | only depth>20 throw at approval | Add explicit ancestor-walk cycle check at save. |
| 8 | §8.5 Cost roll-up estimate | Existing | `approveBom` sums qty×rate → `BomExplosionItem` | Works (at approval, not live Draft preview). |
| 9 | §8.5 Approved BOM not edited in place; new revision | Existing | update blocked non-DRAFT; `reviseBom` clones | Satisfied. |
| 10 | §8.5 Serial/batch policy inherited at WO issue | Partial | `Item` flags exist; enforced in WO (see §6) | Verify WO issue enforcement. |
| 11 | §8.5 Alternatives approved + recorded as actual substitution on WO | Partial | `BomAlternative` list only | No approval flag; WO has no "substituted-from". |
| 12 | §8.6 WO references a specific approved revision; rev 2 doesn't change rev-1 WO | Existing | `WorkOrder.bomId` FK to a specific `Bom`; each revision a separate row | Satisfied. |
| 13 | §8.7 Multi-level BOM | Existing | `explode()` recurses child BOMs | Supported. |
| 14 | §9.2 Planning inputs | Partial | reads `Bin.actualQty/reservedQty` only | Ignores open POs, receipt dates, status, safety/lead/scrap. |
| 15 | §9.3 Netting formula | Change-Required | `required = perUnit×qty`; `avail = onhand − reserved`; `shortage = max(0, …)` | **No scrap, no confirmed-supply-by-date, no existing-demand.** Re-implement to §9.3. |
| 16 | §9.4 Result fields (reserved/expected/action/required-by/source) | Partial | perUnit/required/available/shortage only | Add reserved, expected receipts, action, required-by, snapshot refs. |
| 17 | §9.6 No stock change; what-if | Existing | pure read, writes nothing | Satisfied (but not persisted — §9.5). |
| 18 | §9.6 Don't count draft PO/QI/blocked/damaged/scrap; separate now vs future | Change-Required | `Bin` aggregate, no status filter, no supply term | Status-aware eligible stock + separate expected-receipts. |
| 19 | §9.6 Shortage item/qty/warehouse/required-date/action; partial-production | Partial | `buildable` units figure | No required-date/action; warehouse not per-line. |

## 6. Manufacturing — Production Plans, Work Orders & Genealogy

**Top gaps:** component-serial → VIN genealogy does not exist (WO finish never creates a Vehicle/VIN or captures installed serials); serial-tracked components never selected at issue/consume; issue ≡ consumption (no issued/returned/scrap/variance); Production Plan header/line missing demand-source/priority/plant/readiness/already-produced; WO stores a live `bomId` (not frozen), no VIN/output/quality fields.

| # | PRD requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | §10.2 Plan header (number/plant/period/demand-source/priority/owner/status set) | Missing | `ProductionPlan` only name/status/dates/remarks | Add plant, demandSource, priority, owner; dedicated plan status enum. |
| 2 | §10.3 Plan line (BOM rev/planned/already-produced/remaining/dates/readiness/links) | Partial | `ProductionPlanItem` item/bom/qty/single workOrderId | No roll-up/remaining/readiness/target-dates; one WO per line (should be many). |
| 3 | §10.5 Plan rules (approved BOM; completed rolled up; change-impact review) | Partial | approved filter only on auto-resolve | No completed roll-up from WO `producedQty`; no impact review/audit on post-release change. |
| 4 | §11.2 WO header (frozen BOM rev / planned / plant-line / warehouses / status / serial policy) | Partial | `WorkOrder` live `bomId`, qty, warehouses, narrow status | BOM **not frozen**; status set narrower; no work-centre/dates/priority/owner/serial policy. |
| 5 | §11.3 WO material lines (required/reserved/issued/consumed/returned/scrap/variance + allocation) | Change-Required | only required/consumed/reserved | Add issued/returned/scrap/variance + batch-serial allocation. |
| 6 | §11.5 Issue vs consumption distinction | Missing | issue increments `consumedQty` directly | Add issued-vs-consumed/returned + WIP location. |
| 7 | §11.4 Execution (freeze/reserve/release-readiness/issue-via-Stock/actuals) | Partial | reserve + Stock-Entry posting solid | No BOM freeze, no approval gate, no explicit partial-release, no scrap/rework. |
| 8 | §11.6 Output (good/rejected/scrap/rework + VIN + operator + quality + FG bin) | Missing | only a `MANUFACTURE` FG qty receipt | No reject/scrap/rework/reasons, **no VIN capture**, no quality/operator/bin. |
| 9 | §11.7 Unique VIN linked to output; genealogy = actual installed serials; reason+approval for variance | Missing | no `SerialNo`↔WO link; no genealogy | Create genealogy model + serial selection at issue + VIN at FG receipt. |
| 10 | §13.3 Serial genealogy chain (receipt→QC→WO→VIN→FG→delivery) | Missing | `Vehicle` free-text serials, no relation to WO/SerialNo | **No queryable chain.** Highest-value traceability gap. |
| 11 | §11.7 Cancel after issue = reversal | Change-Required | blocked once produced; no reversal entries | Post reversal vouchers instead of hard-block. |
| 12 | §11.7 Completed ≤ released/planned | Existing | capped at `qty − producedQty` | Enforced (planned-only; no distinct "released" qty). |

## 7. Cross-cutting Platform (Status · Data Model · API/Events · Roles · Reports · NFR)

### Status models & universal rules
| # | Requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | Coherent per-doc status enums (§14.1) | Change-Required | `DocStatus`, `OrderStatus`+`OrderApprovalStatus`, `WorkOrderStatus`, `BomApprovalStatus`, `DeliveryStatus`, `PartyApprovalStatus` | Each thinner than PRD (no PartiallyReceived/InspectionPending/PartiallyAllocated/ReadyToDispatch/Superseded). PO & SO overload one `OrderStatus`. Material Plan has no status (not persisted). |
| 2 | Posted stock-affecting docs can't be deleted | Existing | delete guards `status==="DRAFT"` | OK. |
| 3 | Cancellation after posting = reversal, refs preserved | Existing | `cancelStockEntry` inverse SLEs | Solid; verify same for receipts/DNs (they do reverse). |
| 4 | Unique number + creator + timestamps + status history + refs | Partial | `@unique` names + scalar `createdBy`/`approvedBy`; DMS docs have event tables | No status-history table for core ERP docs; no editor/poster/reverser capture. |
| 5 | Decimal-safe arithmetic + normalized UOM | Partial | mix of `Decimal(18,6)` and `Float`; quantities on `Float` + JS math | **Decimal-safe violated for quantities;** no UOM-conversion master. |
| 6 | Idempotent integration | Missing | no idempotency anywhere | Add keys on posting endpoints. |
| 7 | Approvals/overrides capture user/time/reason/old-new | Partial | `approvedBy`/`approvedAt`; `rejectedReason`; PO revision snapshots | No generic override/approval log with old→new across docs. |

### Data model coverage (§15)
| Proposed entity | Exists as | Status |
|---|---|---|
| companies / plants / cost-centres | — | Missing |
| parties (shared supplier+customer identity) | separate `Supplier`/`Customer` | Partial |
| items | `Item` | Existing |
| item_categories / groups | `Item.itemGroup` string | Partial |
| uoms / conversions | `Item.stockUom` string | Missing |
| warehouses / locations | `Warehouse`/`Rack`/`StorageBin`/`Bin` | Existing |
| item_suppliers | `SupplierItem` | Existing |
| vehicle_models / variants | `Vehicle.model/variant` strings | Partial |
| item_attributes | `ItemSpecification`/`ItemVariantAttribute` | Existing |
| item_batches / serials | `Batch` / `SerialNo` | Existing |
| stock_entries / lines | `StockEntry`/`StockEntryDetail` | Existing |
| stock_entry_tracking | — (strings on line) | Missing |
| stock_reservations / lines | `StockReservation` (header only) | Partial |
| stock_ledger_entries | `StockLedgerEntry` | Existing |
| stock_balances | `Bin` | Existing |
| stock_reconciliations / lines | `StockReconciliation`/`…Item` | Existing |
| purchase_orders / receipts / lines | present (+`PurchaseOrderRevision`) | Existing |
| purchase_receipt_tracking | — | Missing |
| sales_orders / delivery_notes / lines | present | Existing |
| delivery_tracking | — | Missing |
| party_contacts / addresses / documents | docs only | Partial |
| boms / versions / components / alternatives | `Bom`/`BomItem`/`BomAlternative`/`BomExplosionItem` | Partial (no version table) |
| material_plans / lines | — (computed, not persisted) | Missing |
| production_plans / lines | present | Existing |
| work_orders / materials | present | Existing |
| work_order_operations | — | Missing |
| work_order_actuals | scalar aggregates only | Partial |
| serial_genealogy | — | Missing |
| outbox / integration_events | — | Missing |

### API, idempotency & events
| # | Requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | Atomic transaction posting (§16.4) | Existing | services wrap posting in `$transaction` | Strongest area. |
| 2 | Lock/atomic update to prevent oversubscription | Partial | insufficient-stock guard, but no `FOR UPDATE`/serializable | Add locking to issue/receipt posting. |
| 3 | Idempotency keys | Missing | — | Add. |
| 4 | Transactional outbox | Missing | — | Add `Outbox`. |
| 5 | Integration events (§16.5) | Missing | DMS `*Event` tables are per-doc audit, not a bus | Add event emission. |

### Roles, permissions & approvals
> **Correction vs. raw audit:** a global auth proxy exists at `proxy.ts` (shown as "Proxy (Middleware)" in the build; `matcher` covers everything). It enforces **authentication on all `/api/*`** (401 if unsigned) **and a coarse per-area write-gate** (`areaForPath` + `canWrite`) for every POST/PUT/PATCH/DELETE, plus admin-only sections. So authN + coarse authZ are **Existing**; the gaps below are about *fineness*, not basic protection.

| # | Requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 0 | Authentication on all routes | Existing | `proxy.ts` 401s unsigned `/api/*`, redirects pages | Covered centrally. |
| 1 | Coarse server-side write authorization | Existing | `proxy.ts` write-gate via `areaForPath`+`canWrite`; `apiMap` covers items/stock/boms/work-orders/suppliers/POs/receipts/customers/SOs/DNs | Covered (coarse area granularity). |
| 2 | Configurable by company/plant/warehouse/department/action | Missing | 6 roles → 6 areas; no scoping dimensions | Add scoping + per-action rules (P2). |
| 3 | Granular ~14-role matrix (§17) | Missing/Deferred | 6 roles; comment: finer RBAC "PAUSED pending Seeka sign-off" | This is **B6** — intentionally deferred. |
| 4 | Maker-checker (bank/high-value PO/adjustments/BOM/release) | Missing | `approvePurchaseOrder`/`approveSupplier` = state flips, no threshold enforcement, no approver≠creator | Add separation-of-duties on approvals. |
| 5 | Quality-release ≠ warehouse-issue permission | Missing | no distinct quality-release permission | Add (ties to stock-status work). |
| 6 | Field-level restriction (PAN/bank/docs) | Missing | sensitive fields returned to any writer | Add field-level masking by role. |

### Dashboards, reports & alerts
| # | Requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | Management KPIs (§18.1) | Partial | `dashboard.ts` + analytics components | Missing WIP/production-variance, allocated/ready-to-dispatch, traceability, pending-approvals/failed-postings panels. |
| 2 | Operational reports (§18.2) | Partial | `stock-reports.ts`, PO outstanding/overdue | No Material-Shortage, WO-Performance, Vehicle-Genealogy, Delivery/Receipt registers. |
| 3 | Low-stock alert | Partial | computed as a widget | No alert record / notify. |
| 4 | Overdue-PO alert | Partial | computed, display-only | No notification dispatch. |
| 5 | Material-shortage alert | Missing | not persisted/alerted | — |
| 6 | Reconciliation-variance routing | Missing | no threshold routing | — |
| 7 | Notification/automation infra | Missing | no `Notification` model/dispatcher | All §18.3 automations absent (pull/display only). |

### Non-functional & security
| # | Requirement | Status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | FKs, unique constraints, controlled transitions | Existing | relations + 42 `@unique` + status checks | Strong at DB level. |
| 2 | Atomic posting + decimal-safe quantities | Partial | posting atomic; qty on `Float` + JS math | Migrate quantity fields to `Decimal` (careful, non-destructive). |
| 3 | Concurrency (dup receipts/double reservation/overselling/dup serials) | Partial | reserve atomic; serial restore on cancel | TOCTOU race on issue/receipt; no idempotency. |
| 4 | Idempotent APIs | Missing | — | Add. |
| 5 | Audit (creator/editor/submitter/approver/poster/reversal + reason) | Partial | scalar last-actor fields; DMS event trails | No unified audit log for core docs. |
| 6 | Security (RBAC, scope, secure creds) | Partial | JWT HS256 + bcrypt; `proxy.ts` gate | Fine-grained authz gaps (above); ensure prod `AUTH_SECRET` is set (dev default is insecure). |
| 7 | Observability (structured logs, correlation IDs, metrics) | Missing | none found | Add logging/metrics for posting + event failures. |
| 8 | Import/export templates with validated preview | Partial | `items/bulk`, `items/export`, `boms/bulk` | No generic validated import for suppliers/serials/opening stock. |

---

## Prioritised optimisation roadmap

> **Progress:** **P0 shipped** (P0-1…P0-6 — advisory-lock posting, atomic submit-claim, receipt guards, delivery over-dispatch + exact-VIN, party/item status validation, maker-checker; P0-7 Float→Decimal held for a reviewed migration, P0-8 is server config). **P1-1 shipped** — first-class stock statuses: `StockStatus` enum + `StockHold`/`StockHoldEvent` + `Bin.heldQty`; availability (reserve + issue) now subtracts held; hold/release in place from the item stock card. **P1-2 shipped** — material-planning netting rewritten to §9.3: gross (scrap hook), **eligible on-hand excludes held**, available-to-reserve, **confirmed incoming supply** (open PO qty) as a separate term, **net shortage** = gross − available − incoming, per-line **suggested action** (Available / Await receipt / Purchase); planner shows Incoming + Net-short + Action and a 3-state status. (Scrap factor awaits P1-7; persisted plan-run snapshots still open.) **P1-3 shipped** — serial genealogy (§13.3): `SerialGenealogy` link table + `SerialStatus.INSTALLED`; capture a finished VIN + installed component serials on the work-order detail (marks each component INSTALLED so it can't also be sold), queryable both ways; the vehicle detail shows the component genealogy for its VIN. (Full serial-capture-at-WO-issue is P1-4.) **P1-4 shipped** — work-order issue↔consumption split (§11.3/§11.5): `WorkOrderItem` gains `issuedQty / consumedQty / returnedQty / scrapQty` (+ derived variance); **issue** now moves material to WIP (`issuedQty`), the **final FG receipt backflushes** `consumedQty`, and new **Consume / Return / Scrap** actions let you confirm usage, return unused issued material to stores (value out of WIP) or record scrap; the WO detail shows all four quantities + Return/Scrap buttons. **P1-5 shipped** — item governance (§4.2/§4.3): `Item` gains an **operational type** (separate from the commercial `itemGroup`), **allowed-use flags** (canPurchase/manufacture/sell/consume, canBeBomComponent/output), **lifecycle** (Draft/Active/Inactive) and manufacturer, all with behaviour-preserving defaults; server-side enforcement — PO/receipt require purchasable+active, SO/delivery require sellable+active, BOM requires an active output + active components; and item **code / stock-UOM / batch-serial policy are frozen once the item has posted transactions**. Form gets a Classification & governance card. **P1-6 shipped** — item alternate UOMs + conversion (§4.2/§7.9): new `ItemUom` (uom + factor to stock units + purchase/sale flags) edited from an "Alternate units" card on the item; a `stockFactor` helper; the **Purchase Receipt normalises a line's qty & rate to stock units on posting** (serial items stay 1:1), so receiving "2 Box @ ₹120" stocks 24 units @ ₹10. (A DB-backed UOM *master* table + applying conversion to sales dispatch are the remaining slices.) **P1-7 shipped** — BOM scrap/yield: per-component `scrapFactor` on `BomItem` (edited as a Scrap % column on the BOM form), applied in the material-planning gross (`×(1+scrap)`) — activating the scrap hook left in P1-2. **P1-8 shipped** — transactional outbox (§16.4/§16.5): `Outbox` model + `emitEvent(tx, …)` written in the SAME transaction as the business change (committed changes always carry their event, rolled-back ones never do); wired into PurchaseReceiptPosted / DeliveryNotePosted / PurchaseOrderApproved / FinishedGoodsReceived; `GET /api/outbox` (+ stats) and a `dispatch` drain. (A real downstream consumer plugs into the dispatcher later.) **P1-9 shipped** — supplier/customer field + validation gaps (§6): **GSTIN/PAN format validation** (zod, when provided) and **duplicate GSTIN/PAN rejection** on supplier + customer; **supplier bank fields** (name/account/IFSC — marked restricted) + **currency**; **customer PAN + currency**; **supplier-item MOQ**; forms updated to round-trip them. (Field-level PAN/bank masking by role and the shortage→PO-draft handoff remain.) **P1 small items shipped** — (a) **low-stock alerts**: already a dedicated page (`/stock/low-stock`, on-hand vs reorder, sorted by shortfall) — complete bar active push-notification (P2 infra); (b) **unified audit log** (`AuditLog` model + `recordAudit()` helper, committed atomically inside each transition): governance trail for approve/reject/suspend/reactivate on **supplier, customer, PO, SO, BOM**, surfaced at `/accounts/audit-log` + `GET /api/audit-log`. **P1 follow-ups shipped (F1–F5):** **F1** audit trail extended to subsidy/warranty/job-card approvals; **F2** persisted material-plan run snapshots (`MaterialPlanRun` + lines, Save plan → `/manufacturing/material-planning/runs`); **F3** shortage→PO-draft handoff (`createPoDraftsFromPlanRun` — one DRAFT PO per preferred approved supplier, MOQ-aware, unmapped items surfaced as `skipped`); **F4** sales-dispatch UOM conversion (delivery line entered in a sale UOM, stock/SO/serials move in base units; serial items 1:1); **F5** field-level PAN/bank masking (`lib/field-mask.ts` — bank account/IFSC/PAN shown in full only to ACCOUNTS/ADMIN, masked otherwise, with a write-back guard so a masked value never overwrites the stored one). **Remaining (deferred):** DB-backed UOM *master* table (vs per-item `ItemUom`). P2 tier and the destructive P0-7 Float→Decimal migration remain held for sign-off.


Ordered by the PRD's own principle: **correctness/integrity first, then integration/traceability, then masters/scale.** Effort is relative (S/M/L). Items marked **migration** touch existing data — do them carefully, non-destructively, with a review of production rows first.

### P0 — correctness, integrity & safety (do first; mostly additive, low risk)
| # | Item | Why | Effort |
|---|---|---|---|
| P0-1 | Row-lock / atomic conditional update in `postStockLedger` issue+receipt path | Kills the TOCTOU balance race (overselling, duplicate effects) | M |
| P0-2 | Idempotency keys on mutating posting endpoints (stock-entry submit, receipt post, delivery post, reservation) | Retried POST no longer double-posts (§16/§20) | M |
| P0-3 | Purchase Receipt guards: reject cancelled-PO post; hard-fail missing batch/serial; over-receipt cap + configurable tolerance | Prevents bad stock entering the ledger (§7.9) | M |
| P0-4 | Delivery over-dispatch guard + exact-VIN dispatch (match entered VIN to `SerialNo`, drop FIFO) | No dispatch beyond approved; the *right* vehicle leaves (§12.4/§12.7) | M |
| P0-5 | Server-side status re-validation: supplier active on PO, customer active on SO/DN, item purchasable/sellable | Don't trust UI filters (§7.5/§12.3) | S |
| P0-6 | Maker-checker on approvals: approver ≠ creator; enforce PO finance threshold; BOM/WO release gate | Separation-of-duties the coarse write-gate can't give (§17.1) | M |
| P0-7 | Quantity fields `Float → Decimal` + decimal-safe arithmetic in posting/planning/valuation **(migration)** | Decimal-safe rule; prevents drift (§14.2/§20) | L |
| P0-8 | Prod config hardening: ensure `AUTH_SECRET` is set (not the dev default) | Session-signing security | S |

### P1 — integration, traceability & planning correctness
| # | Item | Why | Effort |
|---|---|---|---|
| P1-1 | First-class stock statuses (QI/Blocked/Damaged/In-Transit/WIP/Scrap) on SLE/Bin; make reserve availability status-aware | Correct availability; §5.2/§5.4 | L |
| P1-2 | Rewrite material-planning netting to §9.3 (scrap, confirmed-supply-by-date, existing-demand, physical-now vs future) + **persist plan runs** | Planning becomes trustworthy & auditable | L |
| P1-3 | Serial genealogy end-to-end: serial selection at WO issue/consume → VIN at FG receipt → `genealogy` model → queryable receipt→WO→VIN→delivery | The flagship traceability requirement (§13.3) | L |
| P1-4 | Work-order issue-vs-consumption split: issued/returned/scrap/variance + batch-serial allocation + WIP location | Real production actuals; return unused (§11.3/§11.5) | L |
| P1-5 | Item governance: operationalType vs commercialCategory; allowed-use flags; lifecycle (Draft/Active/Inactive); immutability guards | Controls selection + protects history (§4.2/§4.3) | M |
| P1-6 | UOM master + conversions; normalize purchase/sales→stock UOM at receipt/dispatch | Removes free-text UOM risk (§4.2/§7.9) | M |
| P1-7 | BOM scrap/yield (header + per-line) feeding planning gross calc; component validation + explicit cycle check | Accuracy + safety (§8.3/§8.5/§9.3) | M |
| P1-8 | Transactional outbox + integration events (§16.5) | Reliable, replayable cross-module propagation | M |
| P1-9 | Supplier/Customer field + validation gaps: GSTIN/PAN format + duplicate check; supplier bank fields (restricted) + change audit/reapproval; supplier-item MOQ + auto last-rate; customer type/PAN/billing-shipping/currency; field-level PAN/bank masking | Compliance + data quality (§6) | L |
| P1-10 | Shortage → PO-draft handoff (suggestion → draft, never silent auto-approve) | Closes the procurement loop (§7.10) | M |
| P1-11 | Production Plan: demand source/priority/plant/readiness + already-produced roll-up from WO; multiple WOs/line; freeze BOM revision on WO | Plan ↔ WO integrity (§10/§11) | M |
| P1-12 | Alerts + notification infra: low-stock, overdue-PO, material-shortage, reconciliation-variance routing | §18.3 automations | M |
| P1-13 | Unified audit log + status-history for core docs (editor/poster/reverser + reason; approval old→new) | §14.2/§20 audit | M |

### P2 — masters, scale & advanced (defer until P0/P1 land)
| # | Item |
|---|---|
| P2-1 | Company / Plant / Cost-Centre masters + warehouse/plant RBAC scoping |
| P2-2 | Shared Party identity (supplier = customer de-duplication) |
| P2-3 | Vehicle Model/Variant master; typed item attributes by family |
| P2-4 | Two-stage inter-site transfers (source → transit → destination) |
| P2-5 | Granular ~14-role RBAC matrix (**B6**, paused pending Seeka sign-off) + quality-release as separate permission |
| P2-6 | Work-order operations/routing/work-centres; time-phased MRP; capacity scheduling; advanced costing |
| P2-7 | Advanced reports (WO Performance, Vehicle Genealogy, Material Shortage, registers) + observability (structured logs, correlation IDs, posting-failure metrics) |
| P2-8 | Generic validated import/export (suppliers, serials, opening stock) with preview |
| P2-9 | Remove dead `actions/purchase-order.ts` / `actions/purchase-receipt.ts`; datasheet/drawing attachments |

---

## Method & caveats

- **Read-only.** Produced by tracing each PRD requirement to the live Prisma models, `lib/services/*`, and `app/api/*`. No code changed, no migration run.
- **One correction worth noting:** an automated pass initially reported "~160 mutating routes have no auth." That is **wrong** — `proxy.ts` (the Next middleware) enforces authentication + a coarse area write-gate centrally for all routes, so individual handlers don't call `getSession` for that gate. The real authorization gaps are *fineness* (maker-checker, field-level, scoping), captured above.
- **Grades reflect the live `lib/services/*` code**, not the legacy `actions/*` files (which are dead and should be removed).
- Next step after sign-off: pick the P0 block and implement it behind tests, module by module, per the PRD's "do not rebuild working modules" guidance.
