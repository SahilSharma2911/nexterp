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

## Recently shipped (post-B5)

- **Item classifications simplified** to Spare Part / Accessory / General
  (`features/items/item-groups.ts`) — labels only; existing items keep their
  stored value.
- **Stock Ageing merged into Stock Balance** — on-hand qty, value and FIFO age
  (with age-band filter chips) on one screen; `/stock/ageing` now redirects to
  `/stock/balance?bucket=180+`.
