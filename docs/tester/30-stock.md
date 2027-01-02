# Stock

The **Stock** group is where the business manages everything physical it owns: the catalogue of parts and products, the warehouses they live in, the paperwork that moves them between warehouses and out to dealers/customers, and the reports that prove the numbers are right. Store staff, inventory controllers and managers live here every day; as **admin** you can see and do everything.

The sidebar lists the screens in the order stock actually flows: first the **masters** (what exists and where it lives), then **distribution and operations** (things that move stock), then **control** (reports that check the stock is correct). Under the hood Stock is split into four "features" and a role only sees the screens for the features it was granted:

- **stock:masters** — Central Items, Products, Warehouses
- **stock:distribution** — Distribution (item requests, allocations, returns)
- **stock:operations** — Stock Entry, Reconciliation
- **stock:control** — Stock Ledger, Stock Balance, Low Stock Alerts

As admin every feature is on, so you see all nine screens. (Example from the code: a Production role can be given Stock but **not** the ledger.)

> Tip for the whole group: anything that takes stock OUT of a warehouse (Stock Entry issues/transfers, and Distribution allocations/sales) now shows a **green "available" line** under the item you pick and **won't let you type more than is in stock**. You'll test this on the Stock Entry and Distribution screens below — it's the most important thing to check in this group.

---

## Central Items — `/stock/items`

- **What it is:** The master catalogue of parts, components and raw materials (everything except finished products).
- **Why it matters:** Nothing can be received, moved, sold or built unless it first exists here as an item with a code, a unit and a valuation rate. This is the single source of truth every other screen points at.
- **Who can see it:** Roles with the **stock:masters** feature. Admin sees it.
- **Walkthrough:**
  1. Open **Stock → Central Items**. The title reads **"Central Items"** with the note *"Master catalogue — parts, components & materials. Finished Products live on their own page."*
  2. At the top right you see four buttons: **Export**, **Import**, and **New Central Item**. Below the header are summary cards (item analytics) and a scan panel, then the big table of items.
  3. Click **New Central Item**. Fill the form: **Item Code (SKU)**, **Item Name**, **Unit of Measure** (pick from the list, e.g. *Nos*, *Box*), optional **Brand**, **valuation rate**, **reorder level**, and a **Tracking** choice (**None**, **Batch**, or **Serial**) that decides how units get barcoded.
  4. Save. You return to the list and the new item appears. Click a row to open its detail page; use **Edit** there to change it.
  5. Back on the list, try **Import** (upload a spreadsheet of items) and **Export** (downloads the current items as a file).
- **Things to check:**
  - Happy path: creating an item with only the required fields succeeds and it shows in the table.
  - Validation: try saving with a blank Item Code or Item Name — it should block you with a message and not save.
  - The **Tracking** choice sticks (None / Batch / Serial) and matches what you picked.
  - Finished products do **not** appear here (they're on the Products page) — confirm the list is parts/materials only.
  - Export downloads a file; Import shows a clear result/error if the file is wrong.
  - Empty state: on a clean system the table shows a "no items" style message, not an error.

---

## Products — `/stock/products`

- **What it is:** The finished goods you sell or build — the same kind of record as a Central Item, but flagged as a *Finished Good*.
- **Why it matters:** Products are what customers actually buy and what Manufacturing produces, so they need their own clean list separate from parts.
- **Who can see it:** **stock:masters** feature (admin sees it).
- **Walkthrough:**
  1. Open **Stock → Products**. Title **"Products"**, subtitle *"Finished goods — the complete products you sell / build."*
  2. Top right: **New Product**. Below: product summary cards, then the products table.
  3. Click **New Product**. The form is the same item form, but the **Type is locked to "Finished product"** — you can't switch it to a part. Fill **Product Code (SKU)**, **Item Name**, **Unit of Measure**, pricing and tracking, then save.
  4. The product appears in the list. Click a row to open it; there are extra pages under a product for **units/serials**, **batches** and **labels**.
- **Things to check:**
  - A product created here is flagged Finished Good and appears **only** on Products, not on Central Items.
  - The type really is locked to Finished product on the New Product form (no Part/Component option).
  - Happy path create + edit works; required-field validation blocks empty saves.
  - Empty state shows cleanly when there are no products yet.

---

## Warehouses — `/stock/warehouses`

- **What it is:** All storage locations — warehouses, and the racks and bins inside them — in one place.
- **Why it matters:** Every stock figure is *per warehouse*. Receipts, issues, transfers and balances all need a real warehouse to point at.
- **Who can see it:** **stock:masters** feature (admin sees it).
- **Walkthrough:**
  1. Open **Stock → Warehouses**. Title **"Warehouses"**, subtitle *"Warehouses, racks & bins in one place."*
  2. Top right: **New Warehouse**. Below: warehouse summary cards, then a grid/tree of locations.
  3. Click **New Warehouse**, give it a name (and any details the form asks), and save. It appears in the grid.
  4. Click into a warehouse to view/edit it; from there you can manage the racks and bins beneath it.
- **Things to check:**
  - Happy path: create a warehouse, it appears in the grid.
  - Edit a warehouse name and confirm it updates.
  - The grid shows the hierarchy (warehouse → racks → bins) rather than a flat list.
  - Empty state is friendly when no warehouses exist.

---

## Distribution — `/stock/item-requests`  (also opens from `/stock/allocation`)

- **What it is:** One screen for all stock flowing **to and from dealers/distributors** — allocations & sales, internal requests for stock, and returns/replacements. It has four tabs.
- **Why it matters:** This is how stock leaves the company's warehouses for the dealer network (a sale), and how dealers ask for or send back stock. Because it **moves stock out**, it has the green/cap safeguards and an approval step.
- **Who can see it:** **stock:distribution** feature (admin sees it). The "New…" button only shows for users who have **write** permission on Stock.
- **Walkthrough:**
  1. Open **Stock → Distribution**. Title **"Distribution"**. There are four tabs: **Overview**, **Allocations**, **Requests**, **Returns & replacements**. (The old `/stock/allocation` link redirects here to the Allocations tab.)
  2. **Overview** is read-only — a dealer summary, no New button.
  3. On **Allocations**, the button top right reads **New allocation / sale**. On **Requests** it reads **New request**. On **Returns & replacements** it reads **New return / replacement**.
  4. **Create an allocation/sale (the important one):** click **New allocation / sale**. The page **"New Allocation / Sale"** opens.
     - First card **"What are you doing?"** — pick a tile: **Sell to dealer / distributor**, **Sell to customer**, or **Warranty issue**.
     - Next card asks for the **Dealer / distributor** (for a dealer sale) or the **Customer** (search by name, phone, email or PAN), and for a warranty issue a **Warranty claim** to link to.
     - **Items** card: click **Add item**, pick an item, enter a **Qty**. **This is where you test the stock cap (see below).**
     - At the bottom you'll see an amber note: *"This is raised for approval — [approver] must approve before stock moves."* The submit button reads **Raise for approval**.
     - After submitting you get a green confirmation saying it was raised for approval; the approver approves it on the **Requests** tab, then it's fulfilled and stock actually moves.
  5. **Create a request:** **New request** lets someone ask for stock; it's checked, approved and reserved before it moves.
  6. **Create a return/replacement:** **New return / replacement** brings stock back in from a dealer. A dealer return is inbound, so the button reads **Post return** and it posts directly with no approval.
- **Things to check (stock-moving — do this carefully):**
  - **Green hint matches stock:** on the New allocation/sale Items card, pick an item that has stock. A **green line** appears, e.g. *"10 in stock — you can issue up to 10."* Confirm that number matches the item's real on-hand (cross-check on Stock Balance).
  - **No home warehouse:** if you pick an item with no default warehouse, it shows an amber *"No home warehouse set on this item."* instead.
  - **Zero stock:** pick an item with 0 on hand — the line turns **red/rose**: *"0 in stock — not enough to issue."*
  - **Quantity clamps:** with an item that has, say, 10 available, try typing **50** in Qty. It should **snap back to 10** and briefly show an amber **"max 10"** nudge. You must not be able to leave a number above available.
  - **Server also blocks overselling:** this is key — even if the cap were bypassed, submitting more than exists must fail. Confirm a sale can't post more stock than on hand (a clear error, no negative stock).
  - Sales to a **dealer** require a dealer with a warehouse; sales to a **customer** require a customer; warranty issue can link a claim. Missing required party should block submit.
  - The sale goes into an **approval** state (not posted immediately) — confirm it shows as pending until approved, and only then does stock move.
  - Returns post directly (no approval) and **increase** stock — confirm a return adds stock back.
  - Empty states: each tab reads cleanly when there's nothing yet.

---

## Stock Entry — `/stock/stock-entry`

- **What it is:** The core document that **moves stock**: **Receipt** (in), **Issue** (out), **Transfer** (warehouse → warehouse) and **Manufacture**. You create a draft, then submit to post it to the ledger.
- **Why it matters:** Almost every stock movement that isn't a purchase, sale or work-order runs through here. Getting quantities and valuation right here is what keeps the inventory numbers honest.
- **Who can see it:** **stock:operations** feature (admin sees it). Posting is a write action.
- **Walkthrough:**
  1. Open **Stock → Stock Entry**. Title **"Stock Entry"**, subtitle *"Receipt · Issue · Transfer · Manufacture."* Top right: **New Stock Entry**. Below: summary cards and the table of existing entries (with a **Status** badge: Draft / Submitted, etc.).
  2. Click **New Stock Entry**. Subtitle: *"Create a draft, then submit to post the stock ledger."*
  3. Choose a **Purpose** from the dropdown (each option has a short description). The fields that appear depend on the purpose:
     - A **Material Receipt** asks *"Where is this stock coming from?"* — tiles like **Registered supplier (has a PO)** (which redirects you to **Purchase Receipt** in Buying), or a direct/other source. A direct purchase asks for **Supplier** and **Tax treatment** (and GST rate if taxable).
     - A **Material Issue** asks *"Where is this stock going?"* — **Sale** (redirects to Delivery Note), **Manufacturing consumption** (redirects to Work Orders), or **Internal use / scrap / write-off** (stays here).
     - Transfers show a **Source Warehouse** and **Target Warehouse**.
  4. Fill the optional **Remarks**, **Reference / bill no.** and **Attachment**.
  5. In the **Items** table, click **Add row**, pick an **Item**, enter **Qty** and **Rate**. A small chip shows the item's tracking mode (**None / Batch / Serial**); batch or serial fields appear for those items, with an **Auto-generate IDs** helper for serials.
  6. Click **Create draft**. You land on the entry's detail page with a **Draft** status.
  7. On the detail page: **Edit** to change it; **Send for approval** if approval is required; and when allowed, **Submit & post** to actually move the stock to the ledger. A posted entry can later be undone with **Cancel Entry**.
- **Things to check (stock-moving — do this carefully):**
  - **Green hint on issues/transfers:** pick a **Source Warehouse**, then pick an item on a line. A **green line** appears under the item, e.g. *"10 available — issue up to 10."* Confirm it matches real stock.
  - **Receipts have no cap:** on a pure Receipt (stock coming IN) there's no source, so no green line and no cap — confirm you *can* type any positive quantity there.
  - **Zero stock:** an item with nothing in the source warehouse shows a **rose** line *"0 available — nothing to issue."*
  - **Quantity clamps:** on an issue/transfer line, type a Qty bigger than available — it should **snap back to the available number** and show an amber **"max N"** note.
  - **Server also blocks overselling:** submit an issue/transfer for more than is actually in stock — it must **fail with an error**, not create negative stock.
  - Draft → **Submit & post** actually changes the numbers (check the same item on Stock Balance and Stock Ledger before and after).
  - The "redirect" tiles (PO receipt → Purchase Receipt, Sale → Delivery Note, Manufacturing → Work Orders) send you to the right screen and hide the form — confirm they don't post a stock entry.
  - Validation: a blank item or missing warehouse blocks the draft; a transfer to the same warehouse it came from should be rejected.
  - Money: the **Rate** defaults from the item's valuation rate when you pick an item; confirm it's not ₹0 by surprise.

---

## Reconciliation — `/stock/reconciliation`

- **What it is:** A physical-count adjustment: you type the **actual counted quantity** (and value) for items in a warehouse, and it sets stock to that absolute number.
- **Why it matters:** Real shelves drift from the system (damage, loss, miscounts). Reconciliation is the controlled way to correct it, with a reason recorded.
- **Who can see it:** **stock:operations** feature (admin sees it).
- **Walkthrough:**
  1. Open **Stock → Reconciliation**. Title **"Stock Reconciliation"**, subtitle *"Set absolute on-hand quantities & valuation."* Top right: **New Reconciliation**. The table shows past reconciliations with a status filter: **Draft**, **Submitted**, **Cancelled**.
  2. Click **New Reconciliation**. Subtitle: *"Enter counted quantities, then submit to adjust stock."*
  3. Optionally add a **Remarks** line (*"Optional — reason for the count…"*).
  4. For each row pick an **Item**, a **Warehouse**, the counted **Qty**, a **valuation rate**, and a **Reason** from the dropdown: **Count correction**, **Damaged / defective**, **Expired**, **Return**, **Lost / theft**, **Found extra**.
  5. Submit. The stock for those items is adjusted to the counted figures and a ledger entry records the difference.
- **Things to check:**
  - Happy path: set an item's count to a new number, submit, then confirm Stock Balance now shows exactly that number.
  - The entered number is **absolute** (it sets the on-hand to that value), not added to it — verify with a before/after check.
  - Each **Reason** option is selectable and saved on the line.
  - Validation: negative quantity or negative rate is blocked; a row with no item/warehouse is blocked.
  - A submitted reconciliation can be viewed; status filters (Draft/Submitted/Cancelled) work.
  - Empty state is clean when there are no reconciliations.

---

## Stock Ledger — `/stock/ledger`

- **What it is:** A read-only log of **every stock movement**, newest first (up to 500 rows).
- **Why it matters:** It's the audit trail — every receipt, issue, transfer, sale, reconciliation shows here, so you can prove *why* a number changed.
- **Who can see it:** **stock:control** feature (admin sees it). Some roles with Stock access are deliberately **not** given the ledger.
- **Walkthrough:**
  1. Open **Stock → Stock Ledger**. Title **"Stock Ledger"**, subtitle *"Every stock movement, most recent first (max 500)."* Summary cards sit above the table.
  2. Each row shows the item, warehouse, movement and the running figures. The list can be filtered to a single item or warehouse (e.g. by following a link from another screen); when filtered, the subtitle names the item and a **Show all items** link appears top right to clear it.
- **Things to check:**
  - After posting a Stock Entry, Reconciliation or allocation, a matching row appears at the top of the ledger.
  - The **Show all items** link only appears when filtered, and clears the filter when clicked.
  - It's read-only — there are no create/edit buttons.
  - Empty state: a clean system shows "no movements", not an error; a bad item link in the URL doesn't crash the page.

---

## Stock Balance — `/stock/balance`

- **What it is:** The current picture: on-hand **quantity, value and ageing** for each item per warehouse.
- **Why it matters:** This is the "what do we have right now and what's it worth" report — used for valuation and to spot slow-moving stock.
- **Who can see it:** **stock:control** feature (admin sees it).
- **Walkthrough:**
  1. Open **Stock → Stock Balance**. Title **"Stock Balance"**, subtitle *"On-hand quantity, value & ageing per warehouse."* Top right shows a **Total value** figure.
  2. Summary cards sit above a table of balances. Rows can be bucketed by age: **0–30**, **31–90**, **91–180**, **180+** days.
- **Things to check:**
  - The quantities match what you expect after your Stock Entry / allocation / reconciliation tests.
  - **Total value** at the top equals the sum of the rows' stock value.
  - The age buckets (0–30 / 31–90 / 91–180 / 180+) filter the rows.
  - Read-only — no create/edit actions.
  - Empty state is clean on a fresh system.

---

## Low Stock Alerts — `/stock/low-stock`

- **What it is:** A list of items that have fallen **below their reorder level**, with how much to order.
- **Why it matters:** It's the reorder worklist — it stops the business running out of parts.
- **Who can see it:** **stock:control** feature (admin sees it).
- **Walkthrough:**
  1. Open **Stock → Low Stock Alerts**. Title **"Low Stock Alerts"**, subtitle *"Items whose on-hand has fallen below their reorder level."* Top right shows a count like *"3 items to reorder."*
  2. A grey explanation box describes the rule: an item appears when its **reorder level** (set on the item) is above zero **and** its total on-hand across all warehouses has dropped below that level. **Shortfall = reorder level − on hand**, and quantity already on open purchase orders is shown so you only order the rest.
  3. Below is the table of low-stock items with their shortfall.
- **Things to check:**
  - An item with a reorder level that you then drop below (via an issue/reconciliation) appears here; one comfortably in stock does not.
  - An item whose reorder level is **zero/unset** never appears (the rule requires reorder level > 0).
  - The count top right matches the number of rows.
  - The shortfall math (reorder level − on hand) is correct, and on-order quantity is shown.
  - Read-only; clean empty state ("nothing to reorder") when all stock is healthy.
