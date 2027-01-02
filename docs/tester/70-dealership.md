# Dealership (DMS)

This group is the heart of the dealer business. It follows every EV unit from the factory floor all the way to the customer's driveway (allocate → dispatch → receive → PDI → deliver), and it manages the people and partners around that journey: the dealer and distributor network, spare parts and accessories, the carriers who move the vehicles, and the customers who buy them. Seeka head-office staff (you, as admin) do the early steps — register units, allocate them, dispatch them — while dealers finish the journey (receive, inspect, hand over) in their own portal.

> **Who can see it.** Most screens here are gated on the **`dms:catalog`** feature (Vehicles, Dealers & distributors, Customers, Parts & Accessories, PDI Checklist). Three are gated on **`dms:stock`** (Dealer Stock, FIFO Allocation, Transporters). An admin sees all of them. A DEALER login does **not** get this group at all — dealers are confined to their own "My Dealership" portal.
>
> **Never-show rule (test this).** A DEALER login must never see Seeka's internal money — cost/purchase rate, vouchers, stock value, or ledger figures. If you ever log in as a dealer and can see a purchase rate, a stock value, or a voucher, that is a bug. Note it.

---

## Vehicles — `/dms/vehicles`

- **What it is.** The unit register for every EV — one row per physical vehicle, identified by its VIN. Each row carries the battery serial and state-of-health (SoH), the model, where it currently sits (warehouse or dealer), its consignment reference, and its lifecycle status.
- **Why it matters.** This is the operational worklist that drives the whole business — it tells staff what the *next step* is for every unit, and it's where a vehicle's journey from warehouse to customer is recorded and tracked.
- **Who can see it.** Gated on `dms:catalog`. Admin sees everything.

### Walkthrough — the list

1. Open **Dealership › Vehicles** in the sidebar.
2. The page header reads **"Vehicles"** with the subtitle "EV units — VIN, battery & motor lifecycle" and two buttons on the right: **"Add existing finished good"** and **"New Vehicle"**.
3. Below the header you'll see a scan panel, a compact analytics strip, then the main table.
4. The table columns are: **VIN** (with a small vehicle thumbnail, clickable), **Model** (with variant), **Battery** (serial), **SoH** (green ≥80%, amber 60–79%, red below), **Location** (warehouse), **Dealer**, **Consignment**, **Status**, and **Next step**.
5. The **Consignment** column shows a batch code chip. Click a chip — the list filters down to just the units in that consignment, and a clear-filter pill ("Consignment <code> ✕") appears at the top. Click the ✕ to clear it.
6. The **Status** badge reads one of: In-Stock, Allocated, In Transit, At Distributor, At Dealer, PDI Passed, Delivered, or In Service. The **Next step** column spells out the single next action (e.g. "Allocate to dealer/distributor", "Dispatch to dealer", "Receive", "Run PDI", "Deliver to customer").
7. Use the search box ("Search VIN, model or serials…") and the status dropdown ("All statuses" plus each status) to filter.

### Walkthrough — "New Vehicle" (bulk register from finished goods)

This is the everyday way to bring freshly-built units into the register.

1. Click **New Vehicle**. The page header reads **"Add Vehicle Units"** — "Register finished-good units in bulk … each unit gets an auto VIN".
2. Under **"Models & quantities"**, the **Finished good** picker lists each model with its live stock, e.g. *"EV-CITY — City EV · 12 in stock"*.
3. Pick a model. A line appears below in **green**: *"12 in stock — you can register up to 12."* If a model has none, it shows amber: *"0 in stock — build more via a Work Order first."*
4. Set **Quantity**. The field is **hard-capped at the stock figure** — type 99 against a model with 12 in stock and it snaps back to 12, the box turns amber, and a "max 12" hint appears. Optionally set **Colour** and a **Warranty plan** (per model/line).
5. Click **Add model** to register several models at once. The footer shows a running total: *"N units will be created."*
6. Under **"Allocate (optional)"** you can pick a **Dealer / distributor** to hand the whole batch to now, or leave it blank to keep the units in stock (allocate later via FIFO).
7. Click **Create N units**. A toast confirms (e.g. "Created 12 units · allocated 12 to the dealer") and you return to the list.

### Walkthrough — "Add existing finished good" (single-unit register)

Use this to enter one already-built unit with its full identity — and to drop it in at its *current* stage (e.g. already at a dealer) instead of re-walking the whole lifecycle.

1. On the Vehicles list, click **Add existing finished good**. The header reads **"Add an existing finished good"** — "Register one already-built unit with full details … It enters the lifecycle as In-Stock."
2. **Identity** card: enter **VIN** (required), Chassis no., Key no., and pick the **Finished good (model)** — its variant, colour, specs, image and price are inherited from the catalog.
3. **EV powertrain** card: Motor / Controller / Inverter / Battery / BMS / Charger serials and **Battery SoH (%)**.
4. **RTO registration & insurance** card: if the model needs RTO, fill Registration status/no., RTO office, registered-on date; otherwise it shows a "Non-RTO model" note. Insurer, policy no. and validity can always be recorded.
5. **Commercial** card: pick the **Current stage** (In-Stock, Allocated, At Dealer, Delivered, etc.) and a **Dealer**. Note the rule: **any stage past In-Stock requires a dealer** — the form blocks submit and shows "Pick the dealer this unit is with (required past In-Stock)".
6. Click **Add vehicle**.

### Walkthrough — a vehicle's lifecycle (open a unit)

1. Click any **VIN** to open the unit. A warranty banner sits up top; below are tabs: **Overview, Dispatch, PDI, Handover, Documents**.
2. On **Overview** the **Lifecycle** card shows a horizontal **stepper** — filled circles for completed stages, a ringed circle for the current one, muted for what's ahead. The **direct** route is: At Warehouse → Allocated → In transit → At dealer → PDI passed → Delivered. If the unit goes **via a distributor**, the stepper adds the extra hops (To distributor → In transit → At distributor → To dealer → In transit → At dealer …).
3. Below the stepper is an **Activity** timeline of every movement, and (while the unit is still with Seeka) an **Accessories · billed at delivery** section where you can pre-fit accessories (Add accessory, pick item / qty / rate, or scan a barcode).
4. **Staff only do the first two steps.** The action button at the top of the Lifecycle card changes with the stage:
   - **In-Stock →** **"Allocate to dealer/distributor"**.
   - **Allocated →** **"Dispatch"** (truck icon).
   - For **In transit / At distributor / At dealer / PDI Passed**, there's no action button — instead a grey note explains the holder (dealer or distributor) does those steps in *their* portal, and "You can follow progress here but can't run them on their behalf."

**Allocate dialog.** Opens "Allocate to dealer/distributor". It shows a FIFO hint (green "Oldest in-stock unit … first in line" or amber "N older in-stock units … FIFO allocates those first"), and a suggested dealer if one has open demand. Pick a **Dealer**, then a **Warranty plan** — **the plan is required here**; it's locked in and carried to the customer at delivery. Click **Allocate**.

**Dispatch dialog (requires the unit be Allocated first).** Opens "Dispatch to <dealer/distributor>".
   - **Transporter** — a saved-carrier picker (Combobox). Pick one and it prefills the transporter name and truck/vehicle number; a "+ Add transporter" link jumps to the Transporters page. If none are saved, it says so.
   - Then **LR / docket no.**, **E-way bill no.**, **Dispatch date**, **Expected arrival**, and an optional note.
   - If the unit is part of a consignment with more allocated siblings, a checkbox appears: *"Dispatch all N units in this consignment (<code>) together"* — the same logistics apply to every still-allocated unit in the batch, and the button changes to "Dispatch N units".
   - Click **Dispatch**.

**Receive / PDI / Deliver** happen in the dealer's portal (and are covered in the portal guide), but the templates exist here too: the **PDI** dialog lists every checklist item with Pass/Fail toggles and an Inspector field (all must pass to advance to "PDI Passed"); the **Deliver** dialog captures the customer, re-confirms the warranty plan, carries over fitted accessories, and issues the certificate on hand-over.

### Things to check

- **Happy path.** Register a batch → allocate one unit (with a plan) → dispatch it (with a transporter + docket). Watch Status and Next step update, and the stepper advance.
- **Stock cap (important).** On "New Vehicle", confirm you **cannot** set a quantity above the green in-stock figure; it snaps down and shows "max N". Confirm a 0-stock model shows the amber "build more via a Work Order" hint.
- **Warranty plan gating.** Try to Allocate (or Deliver, or commit an auto-allocation) without choosing a warranty plan — the confirm button stays disabled.
- **Dispatch needs Allocated.** An In-Stock unit shows no Dispatch button — you must allocate first.
- **Consignment.** Click a Consignment chip and confirm the list filters; clear it. On a consignment with multiple allocated units, confirm the "Dispatch all N together" checkbox appears.
- **Register-at-stage validation.** On "Add existing finished good", pick a stage past In-Stock without a dealer — confirm the form blocks with the dealer-required message.
- **Empty states.** A brand-new unit's timeline reads "No movements yet — allocate this vehicle to start its journey."

---

## Dealers & distributors — `/dms/dealers`

- **What it is.** The dealership network, shown as two lenses: **Distributors** (each card lists the dealers under it) and **Independent dealers** (dealers that sit under no distributor).
- **Why it matters.** It's the org chart of who sells where — distributors manage a sub-network of dealers, and vehicles can route through a distributor before reaching a dealer. Dealer **tier** (Platinum / Gold / Silver / Standard) also feeds the FIFO allocation priority.
- **Who can see it.** Gated on `dms:catalog`.

### Walkthrough

1. Open **Dealership › Dealers & distributors**. Header: "Dealers & distributors — Dealership network … Onboard new ones from Settings › Users."
2. There's a compact analytics strip, then a two-tab view: **Distributors** and **Independent dealers**.
3. On **Distributors**, each distributor is a card with a Distributor badge and a "N dealers" count; the dealers beneath it are listed as clickable rows (code, city/state, vehicle count). Click a distributor header or a dealer row to open its detail page.
4. On **Independent dealers**, dealers that belong to no distributor appear as standalone cards in a grid.
5. To add or edit: dealers/distributors are created from **Settings › Users** (set the Type). On a dealer's detail/edit form you set its **Type** (Dealer or Distributor), its **Distributor** parent (or "Independent — no distributor"), and its **Dealer tier**.

### Things to check

- **Happy path.** Confirm a distributor card lists its child dealers, and the count matches.
- **Parent link.** Create a dealer under a distributor (set its Distributor) — confirm it appears nested under that distributor, not in the Independent tab. Set it back to Independent — confirm it moves to the Independent grid.
- **Empty states.** "No distributors yet" links you to Settings › Users; "No independent dealers" explains every dealer currently sits under a distributor.
- **Disabled dealers** show a "Disabled" badge.

---

## Customers — `/dms/customers`

- **What it is.** Everyone across the whole network who has bought (or been registered) — with what they bought and which dealer / distributor (or Seeka directly) sold it.
- **Why it matters.** One place to see the end-customer base and total sales value across the network, regardless of who made the sale.
- **Who can see it.** Gated on `dms:catalog`.

### Walkthrough

1. Open **Dealership › Customers**. Four stat cards run across the top: **Customers**, **With a purchase**, **Vehicles sold**, **Total sales value**.
2. Below is the customer table (name, seller, vehicles / parts bought, value).
3. To add one, click **Add customer** (top right; appears only if you have write access). The dialog has three sections — **Contact** (Full name *required*, Phone, Email), **Identification (KYC)** (PAN, Aadhaar), **Address** (lines 1–2, City, State, Pincode). Click **Add customer** to save.

### Things to check

- **Happy path.** Add a customer with just a name — confirm it saves and appears, and the "Customers" stat goes up.
- **Validation.** The "Add customer" button stays disabled until a name is typed.
- **Empty state.** With no customers: "No customers yet. Add one, or they appear here once a vehicle or part is sold."
- **Permissions.** A read-only user should not see the "Add customer" button.

---

## Parts & Accessories — `/dms/parts`

- **What it is.** Spare-parts and accessories stock, drawn from the Items catalog, shown under a two-way toggle.
- **Why it matters.** Parts and accessories are the other things dealers sell and fit (helmets, mats, spares) — this gives a focused stock view without the rest of the item catalog.
- **Who can see it.** Gated on `dms:catalog`.

### Walkthrough

1. Open **Dealership › Parts & Accessories**. Header: "Spare parts and accessories stock (from Items)".
2. A segmented toggle switches between **Spare Parts** and **Accessories**. Each view shows its own stats strip and a filtered items table.
3. The **New** button on the right changes with the toggle — **"New Spare Part"** or **"New Accessory"** — and takes you into the Items "new" form pre-set to that group.

### Things to check

- **Happy path.** Toggle between Spare Parts and Accessories — confirm the table and stats refresh and the "New …" button label changes.
- **Correctness.** The figures here should match the underlying Items stock for those groups.
- **Never-show rule.** Remember: a dealer login must never see Seeka cost/valuation figures on any item.

---

## Dealer Stock — `/dms/dealer-stock`

- **What it is.** Inventory held across dealer warehouses — summarised per dealer (warehouses, items, qty, stock value) with the detailed stock lines below. From here you **Allocate** stock to a dealer or **Return / replace** it.
- **Why it matters.** It's how parts/products move between Seeka and dealer warehouses, and how you see what each dealer is holding.
- **Who can see it.** Gated on `dms:stock`.

### Walkthrough

1. Open **Dealership › Dealer Stock**. The header shows a **Total** value, plus two buttons: **Return / replace** and **Allocate**.
2. The **By dealer** table lists each dealer (code + name, clickable), their warehouse count, item count, total qty and stock value. Below it is a **Stock lines** table.
3. Click **Allocate** (or **Return / replace**) to reach the movement form. Header: "Allocate / Return Dealer Stock — Move stock to or from a dealer warehouse."
4. **Movement** card: pick a **Direction** — "Allocate to dealer/distributor" or "Return from dealer" — and a **Dealer** (only dealers that have a warehouse appear; if none do, it tells you to add one on the dealer first).
5. **Items** card: add one or more lines. For each item, a **green** availability hint shows under the picker, e.g. *"From <warehouse> · 40 available — move up to 40"* (it turns **red** "0 available — nothing to move" when empty). On allocate, this reads the item's own home warehouse; on return, it reads the dealer's stock.
6. The **Qty** box is **hard-capped at that available figure** — typing more snaps it down, turns the box amber, and shows a "max N" hint.
7. Add a remark if you like, then click **Allocate** (or **Return**). A green confirmation shows the posted Stock Entry number.

### Things to check

- **Happy path.** Allocate a small qty of a part to a dealer — confirm the success banner, then check the dealer now shows that stock on the Dealer Stock summary.
- **Quantity cap (test this).** Try to move **more than the green available figure** — confirm it won't let you (snaps down, amber, "max N").
- **Return side.** Switch Direction to "Return from dealer" — confirm the availability hint now reads the *dealer's* stock, and the cap follows it.
- **Missing warehouse.** Pick a dealer with no warehouse (if any) / an item with no home warehouse — confirm the clear error asking you to set a warehouse first.
- **Empty state.** With no dealer stock: "No dealer holds stock yet. Use 'Allocate' to move stock into a dealer's warehouse."

---

## FIFO Allocation — `/dms/allocation`

- **What it is.** The auto-allocation workspace — it matches in-stock vehicles to open dealer demand using your FIFO policy, lets you preview the plan before committing, and is where you tune the rules.
- **Why it matters.** Instead of hand-picking a unit per request, this assigns the oldest stock first and breaks ties by your configured priorities (dealer tier, region, variant, colour). It keeps allocation fair and auditable.
- **Who can see it.** Gated on `dms:stock`.

### Walkthrough

1. Open **Dealership › FIFO Allocation**. Header: "Match stock to dealer demand — your policy, previewed before commit."
2. The top card is **Auto-allocate** with a **Run auto-allocate** button (⚡).
3. Below, **Allocation requests (demand)** lists each dealer request: request code, dealer (with a Dealer/Distributor tag and a "→ Production" tag if a shortfall was sent to the factory), model, qty allocated/needed, priority and status (Pending / Partial / Fulfilled / Cancelled). Row actions let you send a shortfall to Production (factory icon), cancel an open request (✕), or delete a closed one (trash) — each behind a confirm dialog.
4. A **FIFO aging** card and an **Allocation activity** timeline sit alongside.
5. On the right, **FIFO rules configuration** shows the current policy as a read-out: Allocation method, Rule priority, Region priority, **Dealer tier priority**, Variant priority, Color priority. Click **Manage rules** to edit.
6. In **Manage FIFO rules**, reorder each priority list with the up/down arrows (the note reminds you "Oldest stock always moves first — these orderings only decide who wins a scarce unit"). Set the Allocation method, toggle **Match variant too** and **Allow partial fulfilment**, and set **Safety stock**, **Max / dealer**, and **Aging (days)**. Click **Save rules**.
7. Click **Run auto-allocate** to open the **preview**. It lists, per request, which VINs would go to which dealer (with days-in-stock), and flags any "Short on stock" shortfalls. Pick a **Warranty plan** (required — applied to every allocated unit), then **Confirm & allocate N**. Nothing moves until you confirm.

### Things to check

- **Happy path.** With some in-stock units and open requests, run auto-allocate, review the preview, pick a plan, and confirm — then confirm the units now show Allocated on the Vehicles list.
- **Preview is non-committal.** Open the preview and **Cancel** — confirm nothing was allocated.
- **Warranty plan required.** The "Confirm & allocate" button stays disabled until a plan is chosen.
- **Tie-break order.** Change Dealer tier priority in Manage rules, save, re-run — confirm the suggested winners change accordingly.
- **Empty states.** No requests: "No requests yet. Raise them in Dealer Requests, then run auto-allocate." No matches: "No matching in-stock vehicles for the open requests."

---

## Transporters — `/dms/transporters`

- **What it is.** A master list of carriers (transporter name, truck/vehicle number, contact, GSTIN) used when dispatching vehicles, plus a detail page per carrier showing its dispatch history.
- **Why it matters.** Saving carriers once means the dispatch team picks a transporter from a dropdown instead of retyping the name and truck number every time.
- **Who can see it.** Gated on `dms:stock`.

### Walkthrough

1. Open **Dealership › Transporters**. Header: "Saved carriers for vehicle dispatch — pick one at dispatch instead of retyping…".
2. The table lists each transporter (name, clickable; "Inactive" badge if disabled), Vehicle/truck, Contact (person · phone), and GSTIN, with **Edit** and delete actions.
3. Click **Add transporter**. The dialog captures **Transporter name**, **Vehicle / truck no.**, **GSTIN**, **Contact person**, **Phone**, **Notes**, and an **Active** checkbox ("shown in the dispatch picker"). Click **Add transporter**.
4. Click a transporter name to open its **detail** page, which shows its saved details and its **dispatch history** (the vehicles dispatched with it).
5. Back in the Vehicles **Dispatch** dialog, this carrier now appears in the transporter picker and prefills the truck number.

### Things to check

- **Happy path.** Add a transporter → open a vehicle's Dispatch dialog → confirm it appears in the picker and prefills the truck number.
- **Edit / delete.** Edit a carrier's truck number; delete one — the confirm dialog notes "Past dispatches keep the name already recorded on them."
- **Active flag.** Uncheck Active — confirm it stops appearing in the dispatch picker (shows an "Inactive" badge in the list).
- **Empty state.** With none saved: "No transporters yet. Add one so the dispatch team can pick it instead of retyping."

---

## PDI Checklist — `/settings/pdi-checklist`

- **What it is.** The template of pre-delivery inspection checks — grouped into areas/categories — that every vehicle's PDI is run against (both for Seeka staff and in the dealer portal).
- **Why it matters.** It's the single source of truth for what "a passed PDI" means. Editing it changes **new** inspections only; PDIs already recorded keep their original list.
- **Who can see it.** Under Settings, gated on `dms:catalog`. (It's listed in the Dealership sidebar group.)

### Walkthrough

1. Open **Dealership › PDI Checklist** (it lives under Settings). Header: "The standard pre-delivery inspection every vehicle is checked against."
2. Checks are grouped into **area cards**; each card header shows "N/N active".
3. To edit a check, click its text and type, then press Enter or click away to save.
4. The **eye** icon hides/shows a check (hidden ones show struck-through and won't appear on new inspections); the **trash** icon removes one (confirm dialog: existing PDIs keep their copy).
5. At the bottom of each card, **Add a check…** adds a new item to that area.
6. The **"Add a new area"** card at the bottom creates a new category — type the **Area / category** name and a **First check**, then click **Add area**.

### Things to check

- **Happy path.** Add a check to an area, then open a vehicle's PDI dialog and confirm the new item appears in the list.
- **Edit in place.** Rename a check — confirm it only commits on blur/Enter and only when actually changed.
- **Hide vs delete.** Hide a check (eye) — confirm it greys out and drops off new PDIs but older recorded PDIs are untouched.
- **Add area.** The "Add area" button stays disabled until both the area name and first check are filled.
