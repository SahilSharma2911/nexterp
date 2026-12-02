# Roadmap / pending work

Design notes for work that is planned but **not built yet**. Keep this list
honest — move an item out once it ships and is reflected in the HLD/LLD.

## BOM / Production module — phase status

The Production Management build ran in phases. Shipped and live:

- **B1 — BOM approval + versions** (draft → pending → approved/rejected, revise
  clones a new version and supersedes older ones).
- **B2 — Alternatives + subassemblies** (per-component alternate items;
  multi-level BOM explosion).
- **B3 — Material planning (MRP)** — `lib/services/material-planning.ts`:
  per-material required / available (on-hand − reserved) / shortage + buildable
  qty.
- **B4 — Production plans** — `lib/services/production-plans.ts`: finished goods
  over a horizon, aggregated requirements, one-click Work Order generation.
- **B5 — Work Order execution** — `lib/services/work-order.ts`: release & reserve
  components, formal Material Issue (consumption), FG Receipt with WIP valuation;
  backflush finish retained as a quick path.

### B6 — RBAC expansion — PAUSED, pending Seeka sign-off

The manager's spec proposed an **11-role access matrix** for manufacturing /
production. It is **not implemented**: the role list and the permission matrix
were derived from our own knowledge + AI and were explicitly flagged as
**needing Seeka team approval before we build**.

**Current state (shipped):** a simple role-per-user model in
[`lib/permissions.ts`](../lib/permissions.ts) — 6 roles
(`ADMIN · STOCK · BUYING · SELLING · ACCOUNTS · VIEWER`) × 6 areas
(`stock · manufacturing · buying · selling · accounts · dms`), with `canWrite` /
`canSeeNav`. Manufacturing today falls under the `STOCK` role's write access.

**When we resume B6:**
1. Get the **final approved role list** from the Seeka team (the 11-role matrix
   is a draft, not signed off).
2. Decide the model: extend the enum `Role` + `WRITE`/`NAV` maps in
   `lib/permissions.ts`, or move to a finer‑grained permission model
   (role × action × document) if the matrix needs per-operation control
   (e.g. approve-BOM vs create-BOM vs release-WO as distinct permissions).
3. Migrate existing users to the new roles.
4. Gate the BOM approval / WO release / issue / receive actions on the new
   permissions (they currently check `canWrite("manufacturing")`).

Until then, manufacturing stays on the existing `STOCK`/`ADMIN` write access.

## Parked modules — built, hidden from nav (next phase)

Fully implemented but **removed from the sidebar** via `HIDDEN_HEADINGS` in
`components/sidebar-nav.tsx`, to be sold as later-phase add-ons. Pages, routes,
data and GL postings all remain live — re-enable by dropping the heading from
that set.

- **Service & Workshop** — Appointments, Job Cards, Technicians, Service Bays.
- **Subsidies** — Subsidy Schemes, Subsidy Claims.

## Buying & Selling upgrade (in progress)

Enriching the six procurement/sales modules to the manager's full spec. Phased,
same rhythm as the BOM module (schema → service → API → UI → tests → deploy).

- **P1 — Supplier & Customer masters + approval** ✅ shipped — full master data
  (GSTIN/PAN, contacts, addresses), commercial terms
  (payment/credit/credit-limit/MOQ/delivery terms), documents (S3), approval
  workflow (Draft → Approved/Rejected/Suspended). Customer has classification
  (dealer/distributor/fleet/institutional) + an optional link to the DMS Dealer.
  Approved-only parties are offered in PO/SO pickers.
- **P2 — Supplier item-mapping & performance** ✅ shipped — supplier↔item (SKU,
  lead time, price, preferred) on the supplier detail; performance card (orders,
  purchase value, on-time %, avg delay, last order). Rejection rate lands with
  P4 QC.
- **P3 — Purchase Order** ✅ shipped — header tax (net/tax/grand), approval
  workflow (Draft → submit → Pending → Approve-&-open / Reject, with a Finance
  threshold advisory), revise with version-history snapshots, Close, requirement
  source, and Outstanding/Delayed report filters + receipt-status tracking.
- **P4 — Purchase Receipt** ✅ shipped — per-line QC (accepted / rejected /
  quarantine / damaged, ordered snapshot + excess flag); accepted posts to the
  usable warehouse, **quarantine posts to a separate Quarantine warehouse**
  (held unavailable), rejected is not stocked; bin allocation (storageBin per
  line); **returns to supplier** re-open the PO. Unlocks the supplier
  **rejection rate** (P2).
- **P5 — Sales Order** ✅ shipped — header discount + tax (net/discount/tax/grand),
  approval workflow (Draft → submit → Pending → Approve-&-reserve / Reject),
  **credit validation** (limit vs outstanding invoices + open orders) with a
  Finance override, and **backorder** snapshots (shortage vs on-hand) + a
  Backordered report filter. Approving is what reserves stock.
- **P6 — Delivery Note** ✅ shipped — per-EV VIN/motor/battery serials, transport
  details (transporter/vehicle/driver/destination), dispatch → in-transit →
  delivered lifecycle (separate `deliveryStatus`), dealer receipt confirmation
  (received-by), and delivery exceptions; delivery-status column + filter.
- **P7 — Approval roles** — folds into the paused **B6 RBAC** (Procurement /
  Finance / QC / Dispatch roles — needs Seeka sign-off).

Decisions: "budget check" on PO = a configurable value threshold (true budgeting
deferred); approval **workflows** built now on coarse roles (BUYING / ACCOUNTS /
STOCK / ADMIN), fine-grained roles wired in P7.

## Recently shipped (post-B5)

- **Vehicle lifecycle — rich tabs** ✅ shipped — the thin note-only dispatch /
  receive / deliver dialogs are replaced with professional workspaces, surfaced
  as tabs on the **vehicle detail** page (`Overview · Transport · PDI ·
  Handover`). **Transport / Gate Pass** (`GatePass` + items/photos/events; one
  record, DISPATCH→ARRIVAL phases): transporter/driver/carrier/ETA, a condition
  checklist + photos at each end, receiver sign-off; creating it dispatches
  (ALLOCATED→IN_TRANSIT), arriving advances (→AT_DEALER), cancelling reverts to
  ALLOCATED. **Handover** (`Handover` + items/photos/events): customer + payment,
  a categorised handover checklist, photos, customer sign-off; **Complete**
  reuses `deliverVehicle` (→DELIVERED, GL post, warranty activation, accessory
  issue) and is gated on checklist-done + signed. The PDI tab embeds the PDI
  workspace. `lib/services/gate-pass.ts` + `lib/services/handover.ts`,
  `modules/dms/{gate-pass,handover}/*`, `app/api/{gate-pass,handover}/*`,
  `app/api/vehicles/[id]/{gate-pass,handover}`; 16 new service tests
  (suite 255). Allocation stays its own FIFO module; the old inline dialogs
  remain as a fallback when no tab navigator is wired.
- **PDI workspace** ✅ shipped — a full **Pre-Delivery Inspection** workspace,
  surfaced as the **PDI tab on the vehicle detail** (alongside Transport &
  Handover — the standalone `/dms/pdi` module + sidebar entry were removed so
  all lifecycle steps live in one place), replacing the thin inline check with
  a full screen matching the dealer-ops reference: categorised checklist
  (Pass/Fail/N·A + progress %), photo documentation, a **punch list** of defects
  (severity + assignee → Resolved), **multi-role sign-off** (Technician /
  Service Advisor / Quality Manager / Dealer Manager) and a per-PDI activity
  log. Status is computed from the work (Scheduled → In Progress →
  Failed/Signed Off); a full sign-off auto-advances an **At Dealer** vehicle to
  **PDI Done** and writes to the vehicle timeline. New Prisma aggregate
  (`Pdi` + `PdiItem/PdiPhoto/PdiDefect/PdiSignoff/PdiEvent`),
  `lib/services/pdi.ts`, `modules/dms/pdi/*`, `app/api/pdi/*`. The older
  `VehicleInspection` lifecycle action is left intact for backward compat.
- **Item classifications simplified** to Spare Part / Accessory / General
  (`features/items/item-groups.ts`) — labels only; existing items keep their
  stored value.
- **Stock Ageing merged into Stock Balance** — on-hand qty, value and FIFO age
  (with age-band filter chips) on one screen; `/stock/ageing` now redirects to
  `/stock/balance?bucket=180+`.
- **Warehouses unified** — the separate Warehouses / Racks / Bins menus are now
  one **Warehouses** module: a card grid of warehouses, and each warehouse's
  detail manages its racks & bins inline (add via modal). `getLocationTree` /
  `getWarehouseLocations` in `lib/services/locations.ts`; `/stock/locations`
  redirects to `/stock/warehouses`.
- **Consistent delete confirms** — shared `components/confirm-dialog.tsx`: every
  list/detail delete asks to confirm and, when the service refuses because the
  record is in use, keeps the dialog open and shows the reason **inline**
  (instead of only a toast). Migrated across all cell-actions + simple detail
  dialogs. Combined delete/cancel/reject dialogs (PO/SO/receipt/BOM/invoices/
  supplier/customer/delivery…) keep their bespoke dialog — they carry a
  rejection-reason input — but share the same styling.
