# Manufacturing

This group is where Seeka Motors actually *makes* vehicles: you define a recipe (BOM), plan the materials, grant those materials to a production team's own store, then raise a Work Order that turns raw materials into finished vehicles. Admins and Directors see everything; production-team staff see only their own team ("My Production") and build from the materials granted to them — never from the main company inventory.

> **How to read this guide:** log in as **admin**. In the left sidebar, open the **Manufacturing** group. Each section below matches one item in that group. Buttons, tabs and column names are written exactly as they appear on screen.

---

## BOM — `/manufacturing/bom`

- **What it is:** The Bill of Materials — the per-unit "recipe" for a finished product. It lists which components go into one vehicle, how many of each, and their rates.
- **Why it matters:** A product can't be planned or built until it has an **Approved** BOM. The BOM drives material planning, work-order explosion and the unit cost.
- **Who can see it:** Anyone with Manufacturing read access. Creating/submitting needs Manufacturing write. **Approving** needs the Approve right for Manufacturing (usually a Director); the page tells you who the approver is if you can't approve yourself.

**Walkthrough — create a BOM**
1. On the BOM page you'll see the **Bill of Materials** header with summary cards, then a table of existing BOMs. Use the search box ("Search by BOM or vehicle…") and the **All statuses** dropdown (Draft / Submitted / …) to filter.
2. Click **New BOM** (top right).
3. In **Finished Item**, pick the product this recipe builds (type to search).
4. Set **Produces (units)** — how many finished units this bill is for. *Component quantities below are entered per unit; the bill and cost scale by this number.*
5. (Optional) set **Effective From / Effective Until** dates and **Remarks**.
6. Under **Components**, each row needs an **Item**, **Qty / unit**, and **Rate**. The rate auto-fills from the item's valuation when you pick it. Click **Add component** (top or bottom of the list) for more rows; the trash icon removes a row (you must keep at least one).
7. Each component row can be expanded to set an **Issue from** warehouse and **Alternatives** (substitute items shown as chips).
8. Click **Create draft**. You land on the BOM detail page with status **Draft**.
9. On the detail page click **Submit for approval** (pick an assignee in the dialog). Status becomes **Under Review**.
10. As an approver, click **Approve & release** (or **Reject** with a reason). Once **Approved**, the detail page shows **Create Work Order**, **Check stock** and **Revise**.

**Things to check**
- Happy path: product + at least one component + qty → Create draft → Submit → Approve. The detail page should show a non-zero per-unit cost.
- If you pick an already-known product, the component rows **pre-fill from that product's current BOM** (a blue note says so) — confirm they're editable.
- Money correctness: rate should default to the item's valuation and never sit at ₹0 unless the item genuinely has no cost. Change **Produces (units)** and confirm the total cost scales.
- Empty state: a brand-new product with no BOM should offer the New BOM flow.
- Only an **Approved, active** BOM offers **Create Work Order** — a Draft BOM must not.

---

## Material Planning — `/manufacturing/material-planning`

- **What it is:** A calculator that takes a BOM and a target quantity and tells you how many units you can build now, what's short, and what to procure.
- **Why it matters:** It's the "can we actually build this?" check before committing a Work Order, and it hands shortfalls straight to Purchasing.
- **Who can see it:** Manufacturing read access. Raising a purchase request needs write access.

**Walkthrough**
1. The page opens with analytics cards and a **Plan** panel.
2. In **BOM (approved)** pick an approved BOM (only approved ones appear).
3. Enter a **Quantity** (target units to build).
4. (Optional) pick a **Warehouse** to plan against, or leave it **All warehouses**.
5. The result appears automatically: **Buildable now**, a shortage indicator, and **To procure** (₹, net of incoming POs).
6. The **Material requirements** table lists each material with columns: **Per unit**, **Required**, **Wastage**, **Total need**, **Available**, **Incoming**, **Net short**, **Action**. Tick **Only shortages** to hide rows that are fully covered.
7. Click **Save plan** to keep it (view later via **Saved plans**).
8. If anything is net-short, **Raise purchase request** appears — it opens a purchase request pre-filled with the shortfall.

**Things to check**
- Happy path: an approved BOM + a small qty you have stock for → **Buildable now** equals your target and no shortage shows.
- Validation: pick a qty larger than your stock supports → Buildable drops below target, shortage rows appear, and **Raise purchase request** becomes available.
- Stock/money correctness: **Per unit × Quantity** should equal **Required**; **Net short** should respect **Incoming** POs.
- Empty state: before a BOM is selected the table should be empty / prompt you to choose one.

---

## Production Teams — `/manufacturing/production-stores`

- **What it is:** Each production team (a department with access level **Production**) owns its own WIP store. This screen shows every team as a card and, for a production-role user, is labelled **My Production**.
- **Why it matters:** Work Orders build **only** from a team's store — materials must first be granted there (not taken from main inventory). This is where you confirm what a team is holding.
- **Who can see it:** Admin/Director see every team's card. A production-role user sees only their own team; if they have exactly one team they're taken straight into it.

**Walkthrough**
1. The page shows a card per team: team name, its WIP warehouse, item count, total value, and team members.
2. Click a card to open that team's detail page.
3. On the detail page: a **Production team** badge, a **Team** list (manager + members), the stock currently held, and a table **Allocated to this team** listing each grant.
4. Click **Request materials** to raise a "For production" material request targeting this store.

**Things to check**
- Happy path: open a team and confirm its stock / grants match what was allocated to it.
- Empty state: a team with nothing granted shows "Empty — nothing has been granted to this…" and the grants table says "No materials granted yet."
- No-team state: if no production department exists, the list shows a prompt with **Create a production team** (links to Settings › Departments).
- Money correctness: the card's total value should equal the sum of the team's stock value.

---

## Distribution — `/manufacturing/allocations`

- **What it is:** One hub for materials flowing to and from production teams. It has four tabs: **Overview**, **Allocations**, **Material requests**, **Returns & replacements**.
- **Why it matters:** This is how raw materials actually get into a team's store before a build — either pushed in (Allocation) or pulled by the team (Material request) — plus returns/replacements.
- **Who can see it:** Manufacturing read access. **Allocating** (pushing stock into a store) needs Stock write. **Requesting / returning** needs Manufacturing write. The **New** button changes per tab and only shows if you have the right permission.

**Walkthrough**
1. You land on **Overview** (read-only cockpit) — no New button here.
2. **Allocations** tab: table with **Ref, Team, Movement, Items, Units, Value, When, By**. Search by ref/team/warehouse/person; filter by team. Click **New allocation** to push materials into a team's store.
3. **Material requests** tab: what a team asks for. Click **New request**.
4. **Returns & replacements** tab: click **New return / replacement**.

**Things to check**
- Happy path: create a **New allocation** into a team's store, then confirm the units/value appear on that team's Production Teams detail page.
- Permissions: the New button's label should change with the tab, and disappear on tabs you can't act on.
- Empty state: "No allocations yet" with a short explanation when nothing's been pushed.
- Stock correctness: the **Value** column should reflect the valuation of the items moved.

---

## Work Order — `/manufacturing/work-order`

- **What it is:** The build order. A Work Order (WO) picks an **Approved** BOM and a quantity, **explodes the BOM** into required materials, and — as you record production — **consumes those materials from the team's store** and stocks the finished vehicles.
- **Why it matters:** This is the heart of manufacturing: it converts granted materials into finished goods and keeps the cost/stock books correct. Materials are consumed **proportionally on each finished-goods receipt** (build 5 of 20 → only the material for 5 units leaves stock).
- **Who can see it:** Manufacturing read access; recording production needs Manufacturing write. A production user can only build from their own team's store.

**Core flow — create a WO and build it (test this end-to-end)**
1. On the Work Orders list (header **Work Orders**, with analytics and a production tracker), use the search ("Search by work order no…") and **All statuses** filter (Not Started / In Process / Completed / Cancelled).
2. Click **New Work Order**.
3. Pick a **BOM** (only submitted/approved BOMs appear). If none show, the form tells you to create and submit a BOM first.
4. Set **Quantity to Manufacture**.
5. Leave **Use multi-level BOM (explode to raw materials)** unticked for a simple test, or tick it to explode sub-assemblies down to raw materials.
6. **Production store (build from):** this is the team's WIP store the materials are consumed from. If you're on one team it's locked to it; the help text reminds you materials must be granted to production first.
7. **Finished Goods Warehouse (put vehicle in):** defaults to a warehouse with "finished" in its name — the finished vehicle is stocked here.
8. (Optional) **Remarks**, then click **Create Work Order**. You land on the WO detail page.
9. On the detail page you'll see **Producing** (the item + BOM), a progress bar (produced / target), and four figure tiles: **WIP value**, **Issued value** (materials to WIP), **Received value** (absorbed by FG), and **Rejected (QC)** when applicable.
10. A **Required Materials** table shows each component with columns **Source, Required, Available, Allocated, Issued, Consumed, Returned, Scrap, Rate**. If stock is short, a red banner says how many you can build and offers **Request materials →**.
11. Click **Record production** (top right). In the dialog, **Good units** tab: enter **Good units made** (capped at what stock supports) and click **Record good units**. The **Damaged** tab lets you either **Return / replacement →** or **Scrap on this work order** (logged as rejected output, not stocked).
12. After posting, watch the numbers move: **Consumed** rises on each material (proportional to the units you just built), **Received value** rises, **WIP value** = Issued − absorbed, and the progress bar advances. The **Production history** list records each posting with a **See in Stock Trade →** link.
13. Repeat **Record production** until the WO reaches 100% (good + scrapped) → status **Completed**.

**Advanced (optional):** "Advanced — reserve / issue materials manually" reveals **Release & allocate**, **Issue materials** and **Receive issued (from WIP)** for teams that issue components up front. Most runs don't need this — **Record production** does it on the spot.

**Things to check**
- **Proportional consumption (key):** build a partial quantity (e.g. 3 of 10) and confirm each material's **Consumed** = per-unit × 3, not the whole order. The unmade units' material should stay in the store.
- Stock cap: try to record more **Good units** than stock supports — the dialog should block it and show "you can make at most N right now."
- Shortage path: a WO with insufficient stock should disable **Record production** (shows "Record production — low stock") and offer **Request materials →**.
- Return unused: if more was issued than consumed, **Return all unused** / **Return some** / **Scrap** appear; returned material should go back to available stock (valued, not ₹0).
- Cancel: only allowed before any units are produced (**Cancel** button); it releases reserved components.
- Money correctness: Issued/Received/WIP values should add up; a completed WO's received value should match the finished-goods value.

---

## Finished Goods — `/manufacturing/finished-goods`

- **What it is:** The internal product catalog — every product built via Work Orders, how many are in stock, how many were built, and how many have been registered as vehicle units. Two tabs: **Overview** (analytics) and **Products** (the table).
- **Why it matters:** It's the bridge from manufacturing to sales — the quantity shown is what teams *actually produced* (seeded/transferred-in stock isn't counted), and it's where you turn built units into registered vehicles.
- **Who can see it:** Manufacturing read access.

**Walkthrough — the Products table**
1. Open the **Products** tab. There's a search box ("Search by code, name, variant or team…") and pagination at the bottom (change rows per page).
2. Columns: **Product** (thumbnail + name + code), **In stock** (green when available, amber when zero), **Built**, **Units** (registered VINs), **Work orders**, **Built by** (department chips), **Price**, **Built value**, **Rejected**, and per-row actions.
3. Each row has **Build** (opens New Work Order) and **Allocate** (jumps to vehicle registration for that product).
4. Tick one or more rows → a sticky bar shows "N models selected" with **Create units & allocate** (registers units for all selected models) and **Clear**.
5. Click a product name to open its detail page: KPI tiles (Built / Produced value / Work orders / Rejected), **Built by department**, build trend, the **Recipe (BoM)** list, production history, a production activity log, and **Units allocated to dealers**.

**Walkthrough — quick-edit**
6. On a product's detail page click **Edit details**. A dialog lets you change **Name**, **Selling price (₹)**, **Model number**, and **HSN / tax code**. Save with **Save changes** (name is required). Full specs/BoM are still edited from the item master.

**Walkthrough — Allocate (this is the capped flow to test)**
7. Click **Allocate** on a row (or **Allocate to dealer/distributor** on the detail page, or **Create units & allocate** from the selection bar). This opens **Add Vehicle Units** (`/dms/vehicles/new`) with the model pre-selected.
8. Each line shows "**N in stock — you can register up to N**" and the quantity field is **hard-capped at available built stock**. Registering units now **consumes finished-good stock**.

**Things to check**
- Happy path: after completing a Work Order, the product's **Built** and **In stock** rise; **Built by** shows the producing team.
- **Stock cap (key test):** on the Allocate / Add Vehicle Units form, try to enter a quantity larger than **In stock** — it must clamp to the available number ("max N"); you cannot register more units than have been built. A model with 0 in stock shows "0 in stock — build more via a Work Order first."
- After registering units, confirm **In stock** drops by the number registered and **Units** goes up.
- **In stock** colour: green when > 0, amber when 0.
- Quick-edit: blank name should be rejected ("Item name is required"); a saved price should show in the **Price** column.
- Search & pagination: search by code/name/team filters the list; changing the page size re-pages correctly.
- Empty state: "No finished goods yet. An item appears here once it has a BoM…"

---

## Build Requests — `/manufacturing/build-requests`

- **What it is:** Production's inbox of demand — dealer/distributor allocation requests whose shortfall was handed to Production to manufacture.
- **Why it matters:** It tells the factory what to build and how urgently, and links each request straight to a new Work Order.
- **Who can see it:** Manufacturing read access.

**Walkthrough**
1. The page shows analytics (total requests, units to build, sent to production, awaiting) then a table with columns: **Request, From, Product, Requested, Allocated, To build, Priority, Sent**, and a **Build** action.
2. **From** shows the dealer/distributor with a **Dealer** / **Distributor** badge; **To build** is the shortfall highlighted in blue.
3. Click **Build** on a row to open **New Work Order** and manufacture the shortfall.

**Things to check**
- Happy path: a shortfall sent from DMS › Allocation appears here; **Build** takes you to the Work Order form.
- Numbers: **Requested − Allocated = To build** for each row.
- Priority labels render (not raw codes).
- Empty state: "No build requests. Dealers/distributors send shortfalls here from DMS › Allocation."
