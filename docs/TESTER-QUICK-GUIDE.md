# Seeka Motors — Tester's Quick Guide

*The short version. One row per screen: what it is, and the thing(s) worth testing. For full click-by-click steps, see the big guide.*

---

## Start here (2 minutes)

**Log in** at the app link (locally `http://localhost:3000`):

| Who | Email | Password | Sees |
|---|---|---|---|
| **Admin** | `admin@nexterp.app` | `admin123` | Everything — use for most testing |
| **Dealer 1** | `dealer1@seeka.test` | `dealer123` | Only their own portal |
| **Dealer 2** | `dealer2@seeka.test` | `dealer123` | A *different* dealer (use to test isolation) |

**The menu changes per person** because: *Department → Role → Role-Access (Settings) → what the sidebar shows.* Admin sees all; a dealer sees only the portal.

**6 things worth checking on almost every screen:**
1. **Stock cap (NEW):** any form that moves stock out shows the available qty in **green** and won't let you enter more ("max N", turns amber). Try to exceed it — it must snap back.
2. **Empty state:** a fresh screen shows a friendly message + a Create button, not a blank/error.
3. **Validation:** saving with blanks is blocked with a clear message.
4. **Approvals:** things you raise show up in the approver's **Requests → My Inbox**; approving completes the action.
5. **Confirm dialogs:** delete/cancel asks "are you sure?".
6. **Privacy:** a dealer can't see Seeka cost/ledger or another dealer's data; Aadhaar shows only last 4.

> Report bugs as: screen + login used + steps + expected vs actual + screenshot.

---

## Dashboards

| Screen | What it is | Test this |
|---|---|---|
| **Overview** `/` | Home dashboard, changes per role | Numbers/cards load; looks right for the role |
| **Inventory & Supply** `/dashboards/inventory` | Stock health at a glance | Cards match real stock; charts render |
| **Manufacturing** `/dashboards/manufacturing` | Production KPIs | Loads; no crash when no data |
| **Vehicle Lifecycle** `/dashboards/vehicles` | Where vehicles are in the journey | Counts match the Vehicles list |
| **Dealer & Aftersales** `/dashboards/network` | Dealer network view | Loads; dealer figures look sane |

## Requests / My Workspace

| Screen | What it is | Test this |
|---|---|---|
| **My Inbox** `/approvals` | Approve what's waiting; raise + track requests | Tabs: *Waiting on me / My requests / History*. Approve, decline, forward all work and update status |
| **My Department** `/account/department` | A staff member's own team | (Hidden for admin — test as a non-admin) members/store show |

## Stock

| Screen | What it is | Test this |
|---|---|---|
| **Central Items** `/stock/items` | Master list of all items | Create item (validations); search/filter |
| **Products** `/stock/products` | Product-level catalog | List loads; open a product |
| **Warehouses** `/stock/warehouses` | Storage locations | Create/edit a warehouse |
| **Distribution** `/stock/item-requests` | Allocate/sell stock, handle requests | **Green stock + qty cap** on the allocate/sell form; can't over-issue |
| **Stock Entry** `/stock/stock-entry` | Move/issue/receive stock | Issue & Transfer show **green available + cap**; Receipt has no cap. Draft→Submit posts stock |
| **Reconciliation** `/stock/reconciliation` | Fix counted vs system qty | Enter a count + reason; posts an adjustment |
| **Stock Ledger** `/stock/ledger` | Every stock movement | Movements appear after any entry |
| **Stock Balance** `/stock/balance` | On-hand per item/warehouse | Matches ledger |
| **Low Stock Alerts** `/stock/low-stock` | Items below reorder | Flags the right items |

## Manufacturing

| Screen | What it is | Test this |
|---|---|---|
| **BOM** `/manufacturing/bom` | Recipe per product (per-unit) | Create → Submit → Approve; amounts scale per unit |
| **Material Planning** `/manufacturing/material-planning` | What to buy/build | Suggests from demand |
| **Production Teams** `/manufacturing/production-stores` | Teams + their WIP store | Team + members show ("My Production" for that role) |
| **Distribution** `/manufacturing/allocations` | Send finished goods onward | List/flow works |
| **Work Order** `/manufacturing/work-order` | Build units; consumes materials | Create WO → record production → materials consumed, finished stock goes **up** |
| **Finished Goods** `/manufacturing/finished-goods` | Product catalog + counts | **In stock** (green/amber), Built, Units columns; search+paging; quick-edit (name/price/model/HSN); **Allocate** button |
| **Build Requests** `/manufacturing/build-requests` | Ask production to build | Raise a request; it routes |

## Stock Trade (buying & direct customers)

| Screen | What it is | Test this |
|---|---|---|
| **Suppliers** `/buying/suppliers` | Vendor master | Create → Approve; bank fields need Finance |
| **Purchase Requisition** `/buying/purchase-requisition` | Internal "we need to buy" | Raise; **Generate POs** groups by supplier |
| **Purchase Order** `/buying/purchase-order` | Official order to supplier | Draft→Submit→Approve (Director/Finance over threshold) |
| **Purchase Receipt** `/buying/purchase-receipt` | Receive goods (stock IN) | QC columns; **Auto-generate** serials on submit; stock goes up |
| **Independent Customer** `/selling/customers` | Direct (non-dealer) buyer | Create → Approve |

> Sales Order & Delivery Note are hidden on purpose (Seeka sells through dealers).

## CRM (central / network)

| Screen | What it is | Test this |
|---|---|---|
| **Overview** `/crm` | Funnel snapshot | Loads per role scope |
| **Leads** `/crm/leads` | Enquiries | **Capture Lead**; assign→accept/reject; mark-lost; spam/delete confirm |
| **Customers** `/crm/customers` | Buyer records | Edit fields; back links |
| **Follow-ups** `/crm/follow-ups` | Scheduled touchpoints | Create from list + empty-state CTA |
| **Test Drives** `/crm/test-drives` | Scheduled drives | Scheduled from a **lead's Test-drive tab** (this list is read-only) |
| **Bookings** `/crm/bookings` | Orders in progress | Pipeline: KYC → payment → insurance → registration → PDI → handover; ties to a vehicle |
| **Support Tickets** `/crm/complaints` | After-sales issues | Raise → resolve/close; SLA; per-item read |
| **Lead Routing** `/crm/routing` | Auto-assign rules *(central only)* | Not visible to a sales manager/dealer |
| **Salespeople** `/crm/salespeople` | Sales team | List/manage |
| **Dealer Performance** `/crm/performance` | Dealer scorecards | Figures render |
| **Network Analytics** `/crm/analytics` | Network-wide charts | Loads |
| **Dealer Analytics** `/crm/dealer-analytics` | Per-dealer charts | Scoped correctly |
| **Network Coverage** `/crm/coverage` | Geographic coverage *(central only)* | Central-only gate |
| **CRM Settings** `/crm/settings` | CRM config *(central only)* | Central-only gate |

> Scope check: admin sees all dealers; a sales manager only **their** dealers; a dealer only **their own**.

## Dealership (DMS)

| Screen | What it is | Test this |
|---|---|---|
| **Vehicles** `/dms/vehicles` | Unit register + lifecycle | **New Vehicle** bulk form: green stock + qty cap. Open a unit → stepper **Allocate → Dispatch → Receive → PDI → Deliver**. Dispatch needs a **warranty plan** + transporter/docket/e-way. **Consignment** reference column/filter. "Add existing finished good" sets a unit at its current stage |
| **Dealers & distributors** `/dms/dealers` | Network parties | Tiers (Platinum…Standard); distributor→child-dealer links |
| **Customers** `/dms/customers` | DMS customers | Create/edit; Aadhaar masked |
| **Parts & Accessories** `/dms/parts` | Spares catalog | List loads |
| **Dealer Stock** `/dms/dealer-stock` | Allocate to / return from a dealer | **Green available + qty cap** both directions; can't move more than in stock |
| **FIFO Allocation** `/dms/allocation` | Auto-assign stock by rules | Rules editor (region/tier/variant/colour); preview order |
| **Transporters** `/dms/transporters` | Carrier master | CRUD; detail shows dispatch history; appears in the dispatch picker |
| **PDI Checklist** `/settings/pdi-checklist` | Pre-delivery inspection template | Add/edit lines; both PDI flows use them |

> A **dealer login never** sees this group, nor any Seeka cost/voucher/ledger/stock-value.

## Service & Workshop  *(menu hidden — reach by URL)*

| Screen | What it is | Test this |
|---|---|---|
| **Appointments** `/dms/service-appointments` | Booked service visits | Create an appointment |
| **Job Cards** `/dms/job-cards` | Workshop repair order | Add parts → **green available + cap** on part qty; Estimate→Open→Complete posts parts |
| **Technicians** `/dms/technicians` | Workshop staff | CRUD |
| **Service Bays** `/dms/service-bays` | Workshop slots | CRUD |

## Warranty Management

| Screen | What it is | Test this |
|---|---|---|
| **Reports** `/dms/warranties/analytics` | Warranty stats | Loads |
| **Warranties** `/dms/warranties` | Active coverage | Register/open a warranty |
| **Warranty Plans** `/dms/warranties/plans` | Coverage templates | Create a plan; attaches to a vehicle at allocation |
| **Eligibility Check** `/dms/warranties/eligibility` | Is this unit covered? | Check by VIN |
| **Warranty Claims** `/dms/warranty-claims` | Claims | Draft → Submit → Approve/Reject → Settle; parts route **through the dealer** |
| **Fault Codes** `/dms/warranties/fault-codes` | Failure catalog | CRUD |

## Dealer Portal — log in as a **dealer**

**My Dealership**

| Screen | What it is | Test this |
|---|---|---|
| **Overview** `/portal` | Dealer home | Shows only their data |
| **Shop** `/portal/shop` | Order stock from Seeka | Place an order/request |
| **My Stock** `/portal/stock` | What they hold; sell/return/PDI/deliver | **Sell & Return: green "up to N" + cap**; can't exceed held qty |
| **Account** `/portal/account` | Their statement | Received/Sold/Returned only — **no Seeka cost** |
| **My Customers** `/portal/customers` | Their buyers | List/detail scoped to them |
| **Warranties** `/portal/warranties` | Their units' coverage | Loads |
| **My Network** `/portal/network` | A distributor's child dealers | Distributor can allocate to its dealers |
| **My Requests** `/portal/requests` | Things they asked for | Status timeline |

**My CRM** (dealer-scoped): Overview, My Leads, Follow-ups, Test Drives, Bookings, Customers, Support Tickets, My Performance, My Analytics, Settings — same as central CRM but **only their own** data.

> Privacy must-tests: no Seeka cost/vouchers/ledger; can't open another dealer's records; Aadhaar masked; central-only tools hidden.

## Settings (admin only)

| Screen | What it is | Test this |
|---|---|---|
| **Users** `/settings/users` | Create/manage logins | New user; Department drives the role; one-time password |
| **Departments** `/settings/departments` | Org teams | Create; access level; production teams scoped here |
| **Role Access** `/settings/roles` | Who can see/do/approve what | Toggle a role's View/Edit/Approve → confirm the sidebar/permissions actually change for that role |

---

*That's the whole app. Work top-to-bottom through your sidebar; tick each row's "Test this". Anything odd → note it with the report format above.*
