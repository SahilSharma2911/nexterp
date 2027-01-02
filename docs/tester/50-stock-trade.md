# Stock Trade

> **Stock Trade** is where Seeka buys parts and materials **in** from suppliers (procurement) and keeps records of **direct, non-dealer customers** it sells to. It is used by the Purchasing and Store (warehouse) teams, plus Finance/Director for money sign-off. Note: the group deliberately shows only **buying** screens plus **Independent Customer** — **Sales Order** and **Delivery Note** are hidden on purpose, because Seeka sells vehicles through its dealer network, not in direct sales orders.

The whole procurement story is one chain:

**Purchase Requisition** (someone asks for material) → **Purchase Order** (you commit to buy it from a supplier, at a price, with approval) → **Purchase Receipt** (the goods physically arrive and stock goes **IN**). Suppliers are the parties you order from; Independent Customers are the parties you bill directly.

Before you start: log in as **admin**. The admin account can see every screen in this group and can both create and approve, so you can walk the whole chain end to end by yourself. In the left sidebar, find the group headed **Stock Trade**.

---

## Suppliers — `/buying/suppliers`

- **What it is:** The master list of vendors you buy from (battery, motor, chassis suppliers, service providers, etc.). Each supplier holds contact, tax, commercial and bank details, plus attached documents.
- **Why it matters:** A supplier must exist and be **Approved** before it can be picked on a Purchase Order. This is the start of the buying side.
- **Who can see it:** Anyone with **Buying** access (the row is tagged `buying`). Admin sees it fully. Users without Buying access won't see this item in the sidebar. The three-dot row menu (View / Edit / Delete) and the create button only appear for people who can *write* in Buying.

**Walkthrough — create and approve a supplier**
1. Open **Suppliers** from the sidebar. You land on a page with a header **"Suppliers"**, a row of insight tiles (Purchases this month, Open purchase orders, Payables, On-time delivery, Suppliers), and a table below.
2. Click the **New Supplier** button (top right).
3. Fill the **Identity** card: **Supplier Name** (required), **Category** (dropdown: Battery, Motor, Controller, Chassis, Tyres, Electronics, Packaging, Services), **Group**, **GSTIN**, **PAN**.
4. Fill **Contact & Address** (Contact Person, Phone — 10 digits only, Email, address lines, City, State, Country, Postal code — 6 digits).
5. Fill **Commercial Terms** (Payment terms, Credit period, Credit limit, Min order qty, Delivery terms, Currency) and optionally **Bank** details (Bank name, Account number, IFSC). There is a **Disabled** checkbox to switch a supplier off.
6. Optionally attach documents in the **Documents (optional)** card: pick a document type (PAN Card, GST Registration Certificate, etc.), click **Add document**, choose a file. None are mandatory.
7. Click **Create supplier**. You are taken to the supplier's detail page. The status chip reads **Draft**.
8. On the detail page, approve it: because a fresh Draft (or Rejected) supplier shows a **Reject** button and an **Approve** button when you have approve rights. Click **Approve**, confirm in the dialog ("They'll become selectable on new purchase orders"). The chip changes to **Approved**.
   - **Maker-checker note:** Whoever creates a supplier is the *maker*; approval is the *checker* step. If the supplier has **bank details filled in**, approval needs **Finance (Accounts)** sign-off instead of normal Buying approval. If you can't approve, the screen shows "Awaiting … approval" instead of the Approve button.
9. After approval you can **Suspend** an approved supplier (confirm dialog) and later **Reactivate** a suspended one. You can also **Edit** or **Delete**.

**Things to check**
- **Happy path:** Create → Draft → Approve → Approved; then the supplier appears in the dropdown on a new Purchase Order.
- **Validations:** Supplier Name is required (blank name is rejected). Phone accepts only digits and caps at 10; postal code caps at 6. GSTIN/PAN have format checks.
- **Empty state:** With no suppliers, the table reads **"No suppliers found."**
- **Filter/search:** A search box ("Search suppliers…") and an approval filter (All approvals / Draft / Approved / Rejected / Suspended) at the top of the table.
- **Permissions:** Bank **Account number & IFSC** are shown in full only to Finance/Admin — other roles see a masked value. The **Payment history** card is labelled "finance only" and is blank for non-finance roles. Confirm as admin you *can* see these.
- **Money correctness:** The insight tiles (Purchases this month, Payables) should reflect real posted documents once you have POs/receipts.

---

## Purchase Requisition — `/buying/purchase-requisition`

- **What it is:** A list of **material purchase requests** — the first link in the chain. Requisitions are raised by **Material Planning** (from a saved material plan / Bill of Materials), not created here directly. This screen is where Purchasing *reviews* them and turns them into Purchase Orders.
- **Why it matters:** It's the bridge between manufacturing's material need and actual buying. One requisition can spawn several POs — one per supplier.
- **Who can see it:** **Buying** area. Admin sees all. The action buttons (Generate / Cancel) only appear for Buying writers.

**Walkthrough — turn a requisition into Purchase Orders**
1. Open **Purchase Requisition**. The header reads "Purchase Requisitions — Material purchase requests raised by Material Planning — review, confirm suppliers, then generate POs." Above the table are analytics (total / pending / partly ordered / ordered) and, when there are open requests, an amber banner: **"N purchase request(s) awaiting the Purchasing team."**
2. The table columns are: **Request**, **For manufacturing** (the BOM / finished item it's for), **Target**, **Items**, **Warehouse**, **Raised**, **Status**. Status badges are **Pending**, **Partly ordered**, **Ordered**, **Cancelled**.
3. Click a **Request** code to open its detail page. You'll see the finished product, target build quantity, warehouse, the **Items to procure** table (Required / Ordered / Remaining / Est. rate / Est. value), and a **History** timeline.
4. In the top right, if the requisition is still open, click **Generate Purchase Orders**. The system groups items by each item's **approved supplier** and creates one **draft PO per supplier**. A success toast lists what was created ("PO → Supplier") with a **View POs** link.
   - If an item has **no approved supplier**, it is skipped, and you get a warning like "No POs created — N item(s) have no approved supplier." This is expected — fix the supplier first, then regenerate.
5. Alternatively, click **Cancel** to cancel the requisition (confirm dialog: "It will no longer be actionable by Purchasing. Draft POs already generated are not affected.").
6. A **PDF** button is also available to print the requisition.

**Things to check**
- **Happy path:** Open requisition → **Generate Purchase Orders** → draft PO(s) appear in Purchase Order; the requisition status moves to **Partly ordered** / **Ordered**, and its **History** shows each generated PO linked.
- **Empty state:** With none, the table reads "No purchase requests yet. Raise one from a saved material plan." (You create requisitions from Manufacturing → Material Planning, not here.)
- **Validations / edge case:** Generating with an item that has no approved supplier should skip that item and warn, not crash.
- **Chain integrity:** The generated PO's detail page should link back to this requisition under **Requirement**.

---

## Purchase Order — `/buying/purchase-order`

- **What it is:** The formal order to a supplier — items, quantities, rates, tax, grand total. The middle link of the chain. POs can be generated from a requisition, or created manually here.
- **Why it matters:** This is where money is committed and where **approval (maker-checker)** happens. Only an **Approved / open** PO can be received against.
- **Who can see it:** **Buying** area. Goods receiving is also a Store action, so Store (Stock writers) can *receive* against an open PO even without full Buying rights.

**Walkthrough — create, submit, approve, and receive**
1. Open **Purchase Order**. Header "Purchase Orders — Order goods from suppliers." There's a scan panel, an overview, and the orders table (columns: **Order**, **Supplier**, **Items**, **Total Qty**, **Amount**, **Approval**, **Receipt**).
2. Click **New Purchase Order**.
3. Choose a **Supplier** (only approved suppliers appear), a **Target Warehouse**, optionally a **Required By** date, a **Requirement source** (Manual / Low Stock / BOM / Work Order), a **Tax %**, and **Remarks**.
4. Add item rows: use **Add row**, or **scan an item barcode** (scanner gun + Enter, or the camera button). Pick the item; its **Rate** defaults from valuation and is editable. The footer shows **Net**, **Tax**, and **Grand Total**.
5. Click **Create draft**. You land on the PO detail page; the status badge reads **Draft**.
6. Click **Submit for approval**. The approval chip becomes **Pending Approval**.
7. Approve it: click **Approve & open** and confirm ("Opens the order for receiving and reserves the ordered quantities"). The Receipt status becomes **To Fulfil**.
   - **Maker-checker / threshold note:** A normal PO is approved by the **Director** (Buying approve right). A **high-value** PO (grand total **at or above the Finance threshold**) shows an amber banner and requires **Finance (Accounts)** sign-off — the button reads "Awaiting Finance approval" if you lack that right. As admin you can always approve. A **Reject** button sends it back to draft with an optional reason.
8. On an open (**To Fulfil**) PO you now see: **Create Receipt** (goes to the receipt form pre-filled from this PO), **Revise** (only while nothing has been received yet), **Close** (stop expecting the rest), and **Cancel** (release the ordered quantities). A draft PO instead shows **Edit** / **Delete**.

**Things to check**
- **Happy path:** Draft → Submit → Pending → Approve & open → To Fulfil → Create Receipt. Amount = sum(qty × rate); Grand Total = Net + Tax.
- **Money correctness:** Change Tax % and confirm Tax amount and Grand Total recompute. Confirm the high-value threshold banner appears for a large enough total.
- **Validations:** A PO needs at least one valid item line; qty/rate can't be blank.
- **Revise rule:** **Revise** should be available only before any goods are received; once you've received something it disappears. Revising snapshots the old version (see **Revision history**) and re-reserves stock.
- **Permissions:** As a Store-only user you should still be able to **Create Receipt** against an open PO but not edit/submit it.
- **Empty state & filters:** The table supports search/status filters (e.g. `?status=TO_FULFILL`).

---

## Purchase Receipt — `/buying/purchase-receipt`

- **What it is:** The record that goods physically **arrived** — the last link in the chain. Submitting a receipt **posts stock IN** to the warehouse and, for serialized items, **auto-creates serial (Unit ID) numbers**.
- **Why it matters:** This is the moment inventory actually increases and quality control (QC) happens. It's both a Buying and a Store/warehouse activity.
- **Who can see it:** **Buying** OR **Stock** area (the "New" button is tagged `buying` with `stock` as an alternate). Store staff who receive goods can act here even without full Buying rights.

**Walkthrough — receive stock against a PO (and auto-generate serials)**
1. The cleanest path is from an open PO: on the Purchase Order detail, click **Create Receipt**. (You can also click **New Purchase Receipt** on this list and pick the supplier manually — a "direct" receipt with no PO.)
2. When opened from a PO, a banner reads "Receiving against [PO] — supplier and warehouse are locked to the order," and the item lines are pre-filled with the **remaining** quantities. Header card fields: **Supplier**, **Receive Into** (destination warehouse), **Quarantine Warehouse** (for QC-held stock), **Remarks**.
3. In the **Items** table, each row has QC columns: **Accepted** (the good qty), **Rejected**, **Quarantine**, **Damaged**, plus **Rate** and a computed **Amount**. You can also **scan / type a barcode** to bump accepted qty or add a line, or click **Add row**.
4. **Serial numbers (auto-generate):** if an item is serialized, a **Serial numbers — one per line** box appears with an **Auto-generate** button. Click it and the system fills in exactly one internal Unit ID per accepted unit (so you don't hand-type them). You can also paste the supplier's own serials instead. Batch-tracked items show **Batch / lot** and **Expiry** fields.
5. Click **Create draft**. You land on the receipt detail; status is **Draft**.
6. Review the **Items (QC)** table (Ordered / Accepted / Rejected / Quarantine / Damaged / Returned / Bin / Amount). Then click **Submit**. **This is the step that posts stock IN** and mints the serials. Status becomes **Submitted**.
7. After submit you can: **Create Invoice** (jumps to a purchase invoice pre-filled from this receipt), **Return** (send accepted stock back to the supplier — a dialog caps each line at its returnable qty and reverses stock), and **Cancel Receipt** (reverses the stock received and the linked PO fulfilment). The print button reads **Goods Receipt Note** when linked to a PO, or **Direct Purchase Receipt** when not.

**Things to check**
- **Happy path:** PO → Create Receipt → Auto-generate serials → Create draft → Submit. After submit, the linked PO's **Received** quantity goes up and the item's stock balance increases.
- **Serials:** Click **Auto-generate** on a serialized item and confirm the number of serials equals the accepted qty. Submitting should create those units; check they're visible in inventory.
- **QC correctness:** Put a value in **Rejected** / **Quarantine** / **Damaged**; only the **Accepted** qty should value into stock. An accepted qty **above the ordered qty** is flagged in amber as "Excess over ordered."
- **Money correctness:** Amount = Accepted × Rate; the footer **Total (accepted)** matches the sum. Accepted value on the detail equals the items' amounts.
- **Validations / empty state:** A receipt needs at least one item line with a positive accepted qty. The last item row can't be deleted.
- **Permissions:** Confirm a Store (Stock) user can receive and submit even without full Buying access.
- **Reversal:** Cancel a submitted receipt and confirm stock (and serials) are reversed and the PO re-opens its line.

---

## Independent Customer — `/selling/customers`

- **What it is:** The master list of **direct, non-dealer customers** (fleet buyers, institutions, independent customers) — the selling-side counterpart to Suppliers.
- **Why it matters:** These are parties Seeka bills directly, outside the dealer network. Like suppliers, a customer is created as Draft and must be **Approved** before use. (Because Sales Order/Delivery Note are hidden, this screen is mainly a clean customer register plus selling analytics.)
- **Who can see it:** **Selling** area (the row is tagged `selling`). Admin sees it fully; the create button and row actions need Selling write access.

**Walkthrough — create and approve a customer**
1. Open **Independent Customer**. Header "Independent Customers — Direct (non-dealer) customers you sell to," with selling insight tiles (Sales this month, Open sales orders, Receivables, Over credit limit, Customers) and a customers table.
2. Click **New Independent Customer**.
3. Fill **Identity**: **Customer Name** (required), **Classification** (Dealer / Distributor / Independent / Fleet / Institutional), **Territory**, **GSTIN**, **PAN**, **Currency**, **Group**, and an optional **Linked Dealer** (search and link to a network dealer).
4. Fill **Contact & Address** (same fields and validation as suppliers — phone 10 digits, PIN 6 digits).
5. Fill **Commercial Terms**: **Price list**, **Discount %**, **Payment terms**, **Credit period (days)**, **Credit limit**. There is a **Disabled** checkbox.
6. Click **Create customer**. You land on the customer detail page; status is **Draft**.
7. On the detail page, **Approve** the customer (same maker-checker pattern as suppliers: Reject / Approve, with a confirm dialog; the chip moves to **Approved**). You can later **Suspend** / **Reactivate**, **Edit**, or **Delete**.

**Things to check**
- **Happy path:** Create → Draft → Approve → Approved.
- **Validations:** Customer Name required; Discount % capped 0–100; phone/PIN digit limits; GSTIN/PAN format.
- **Empty state & filters:** Search box and an approval-status filter on the table, like suppliers.
- **Permissions:** Non-selling users shouldn't see this sidebar item; financial fields follow the same finance-only masking pattern.
- **Money correctness:** Receivables / Over credit limit tiles should reflect real data; credit limit entered here is what "over credit limit" checks against.
- **Note on hidden screens:** There is **no Sales Order or Delivery Note** in the sidebar by design — don't go looking for them. Independent Customer is the only selling screen in Stock Trade.
