# Dealer Portal — "My Dealership"

> When you log in as a dealer (for example **dealer1@seeka.test / dealer123**), Seeka keeps you inside your own dealership. You only ever see **your** stock, **your** customers, **your** requests and **your** account. You never see another dealer's data, and you never see anything belonging to Seeka head office — no factory cost prices, no accounting vouchers, no internal ledgers. Everything in the left sidebar under **My Dealership** and **My CRM** is scoped to you.

This section walks through the two sidebar groups that **only a dealer login** sees. Other roles (Seeka staff, admin) do not get these groups. Click each item in the left sidebar exactly as written.

---

## Overview — `/portal`

**What it is.** Your dealership home page. It greets you by name ("Welcome back, …"), shows your dealership name and code under the heading, and gives a live snapshot of your business.

**Why it matters.** It's the first thing a dealer sees after login and proves the portal loaded your dealership (not someone else's).

**Who can see it.** Dealer logins only. (An admin can open it to preview.) A dealer login with no dealership attached sees a "not linked" message instead of an error.

**Walkthrough.**
1. Log in as the dealer. You land on **Overview** automatically (it's the first item in **My Dealership**).
2. Read the heading — it should say **"Welcome back, <your name>."** and show your dealership name + code just below.
3. Look at the four stat cards: **Vehicles assigned**, **Delivered** (with the rupee value sold), **In pipeline**, **Open demand**.
4. Below the cards are three shortcut tiles: **Shop**, **My Stock**, **My Requests**. Click any to jump there.
5. Scroll to **Your details** (contact person, phone, email, GSTIN / Tax ID) and **Address**.
6. Scroll further to the two charts: **My vehicles by stage** and **My deliveries · last 6 months**.
7. At the bottom: **My open requests** and **My vehicles** (a table with VIN, Model, Stage, Customer, Selling price, Delivered).

**Things to check.**
- The dealership name/code in the header is **your** dealership.
- The "My vehicles" table shows a **selling price** but **no cost/purchase price** column.
- Customer names in that table are yours; clicking one opens that customer (inside your scope).
- If data is slow, grey loading placeholders show first, then fill in.

---

## Shop — `/portal/shop`

**What it is.** The Seeka catalogue you can browse and order from. Two tabs: **Vehicles** and **Spare Parts & Accessories** (the second tab count combines parts + accessories).

**Why it matters.** This is where a dealer discovers what Seeka offers and starts a stock request.

**Who can see it.** Dealer logins only.

**Walkthrough.**
1. Sidebar → **Shop**.
2. The **Vehicles** tab opens first, under the heading "Vehicles — Complete, ready-to-sell EVs". The number beside the tab is how many vehicle models exist.
3. Click the **Spare Parts & Accessories** tab. It shows two sections: **Spare Parts** and **Accessories**.
4. Use the **Search the catalogue…** box (top right) to filter by name, code, brand or group — the lists narrow as you type.
5. Open an item to see its detail / request it.

**Things to check.**
- The search filters the visible cards immediately.
- You see catalogue prices / stock indicators, but **no Seeka cost price**.
- Switching tabs keeps the current tab in the page address (the `?tab=` part), so a refresh stays on the same tab.

---

## My Stock — `/portal/stock`

**What it is.** Everything **you currently hold or have incoming**. Tabs: **Vehicles**, **Spare Parts & Accessories**, and — for a distributor only — **At my dealers**.

**Why it matters.** This is the dealer's working stockroom: each vehicle is a unique unit you receive, inspect, deliver or return; parts are quantities you sell or return. The green/amber quantity caps live on the Sell and Return forms reached from here.

**Who can see it.** Dealer logins only. The **At my dealers** tab appears only if you are a distributor with child dealers.

**Walkthrough — vehicles.**
1. Sidebar → **My Stock**. The **Vehicles** tab shows one card per unit (model, variant, VIN, colour, battery SoH).
2. Each card's badge shows its stage. Incoming units read **"Incoming · <stage>"**; units you hold show just the stage.
3. Use **Search VIN, model, colour…** to filter.
4. Click a vehicle card to open its detail page with tabs: **Overview**, **Dispatch**, **PDI**, **Handover**, **Documents**. The primary action button sits on the tab row and changes with the stage:
   - **In transit** → **Confirm receipt** (a dialog; optionally add a note).
   - **At distributor** (distributor only) → **Allocate to my dealer** (pick a child dealer).
   - **At dealer** → **Run PDI** (or **Resume PDI** if one is saved) — opens the PDI page.
   - **PDI done** → **Deliver to customer** — opens the Deliver page.
   - **Allocated** → shows "Awaiting dispatch from Seeka." (no action yet).

**Walkthrough — the PDI page (`…/pdi`).**
1. On an **At dealer** vehicle, click **Run PDI**.
2. Fill **Inspector** and optional **Odometer (km)**.
3. Work through the **Checklist** tabs (categories). For each line, tap **PASS** (green tick), **FAIL** (red X) or **N/A** (grey dash). A red count appears on a category tab if any item failed.
4. Add **Punch list** items for defects (title + severity LOW/MEDIUM/HIGH/CRITICAL), attach **Photo documentation** (up to 12), and type **Remarks**.
5. Watch the top strip: **Progress %**, **Checklist x/total**, **Punch items**, **Failures**.
6. Click **Save progress** to leave and resume later, or **Submit PDI** to finish. If any item failed the button reads **Submit (with failures)**; confirm in the dialog. A pass marks the vehicle ready for delivery; a fail keeps it at the showroom for rework.

**Walkthrough — the Deliver page (`…/deliver`).**
1. On a **PDI done** vehicle, click **Deliver to customer**.
2. In the **Customer** card, search an existing customer (name / phone / email) or click **Add new customer**.
3. Note the text: warranty & coverage are set by Seeka and applied automatically — you only record the buyer.
4. Click **Deliver to customer**, then confirm **Deliver & hand over**. This records the sale, issues the warranty certificate, and marks the vehicle **delivered**. It can't be undone.

**Walkthrough — Sell a part (the quantity cap test).**
1. On the **Spare Parts & Accessories** tab, each card shows the quantity you hold and a **Sell to customer** button (or a disabled **Out of stock** if you hold none).
2. Click **Sell to customer** to open the sell page.
3. Pick/add the customer.
4. In **Quantity**, read the **green** line: "*N in stock — you can sell up to N*".
5. **Cap test:** type a number **larger than N**. The field outlines amber and shows **"max N"**; the value is forced back down to N so you physically cannot oversell. A red helper line also appears ("Enter a quantity between 1 and N").
6. Enter a **Unit price**; the **Total** updates.
7. Click **Sell to customer** → confirm **Sell & issue**. Stock leaves your warehouse.

**Walkthrough — Return stock (the quantity cap test).**
1. From **My Requests → Returns** or the page at `/portal/stock/return`, open **Raise a return**.
2. Pick a **Reason** (Excess / unused, Damaged / defective, Wrong item, Replacement needed). Read the note about what happens (Damaged/Replacement → scrapped and a fresh one sent; Excess/Wrong → back to stock).
3. If you are a child dealer under a distributor, a **Send to** choice appears: **<distributor> (my distributor)** or **Seeka (factory)**.
4. Add one or more item lines. Each picked item shows the **green** held line: "*you hold N <uom> — return up to N*".
5. **Cap test:** set a **Qty higher than you hold**. The field outlines amber, shows **"max N"**, and is forced back to N. (If you somehow submit over, a toast warns "You only hold N …".)
6. Add **Remarks** if needed, then **Raise return**. A toast confirms who will review it (your distributor, or Seeka).

**Things to check.**
- Sell and Return both **cap** the quantity to what you hold — over-typing snaps back and turns amber with **"max N"**.
- The "you can sell up to N" / "return up to N" lines are **green** when you hold stock, **red/rose** when you hold zero.
- A vehicle's action button matches its stage (receive → PDI → deliver), and you only ever act on your own units.
- After selling/delivering, the unit/quantity leaves **My Stock** and appears in **Account**.

---

## Account — `/portal/account`

**What it is.** A running statement of everything you've **taken from Seeka / your distributor** and **sold to customers**, plus **returns**.

**Why it matters.** It's the dealer-facing balance. It deliberately shows only dealer-relevant money — not Seeka's internal accounting.

**Who can see it.** Dealer logins only.

**Walkthrough.**
1. Sidebar → **Account**.
2. Read the four cards: **Stock taken (Seeka / distributor)**, **Sold to customers**, **Returned**, **Net balance**.
3. Below is the statement table: **Date**, **Activity**, **Details**, **Amount**, **Balance**. Each row is tagged **Received**, **Sold** or **Returned**.
4. Amounts show **+** (green) or **−** (red); the **Balance** column is the running total.
5. Make a sale or delivery in My Stock, come back, and confirm a new row appears.

**Things to check.**
- This is **your** statement only — no other dealer's activity.
- There are **no accounting vouchers, journal entries, or Seeka cost figures** — just Received / Sold / Returned.
- An empty account shows a wallet icon and "No account activity yet."

---

## My Customers — `/portal/customers`

**What it is.** The customers **you** have sold to or created, with how many vehicles and total value.

**Why it matters.** Confirms customer data is scoped to the dealer and that sensitive KYC is masked.

**Who can see it.** Dealer logins only.

**Walkthrough.**
1. Sidebar → **My Customers**.
2. The table lists **Customer**, **Contact** (phone · city), **Vehicles**, **Total**, **Last delivery**. Sort by clicking a column header.
3. Use **Search customers by name…** to filter.
4. Click a customer name to open their detail page.

**Things to check.**
- Only your customers appear.
- Where a customer's **Aadhaar** is shown (e.g. inside the customer picker when selling/delivering), it is **masked** to the last 4 digits only (••••  •••• 1234). It is never shown in full.

---

## Warranties — `/portal/warranties`

**What it is.** Warranty certificates issued on the vehicles **you've delivered**.

**Why it matters.** Proves the delivery flow issues a certificate and the dealer can look it up later.

**Who can see it.** Dealer logins only.

**Walkthrough.**
1. Sidebar → **Warranties**.
2. The table shows **Certificate**, **Vehicle** (model/variant + VIN), **Customer**, **Plan**, **Status**, **Registered** (date). Status is a coloured badge: **ACTIVE** (green), **EXPIRED** (grey), **VOID** (red), **TRANSFERRED** (blue).
3. Click a **certificate number** to open its detail (and certificate view).
4. Top-right, click **Check eligibility** to open the eligibility page.
5. If you've delivered nothing yet, you see "No warranties yet. A certificate is issued automatically when you deliver a vehicle."

**Things to check.**
- A certificate appears **after** you deliver a vehicle in My Stock.
- Only warranties for your own deliveries are listed.

---

## My Network — `/portal/network`

**What it is.** For a **distributor** login, the panel to see and allocate stock to its **child dealers**. A plain dealer with no children sees an empty state.

**Why it matters.** Distributors sit above dealers; this is where they push stock down the chain.

**Who can see it.** Dealer logins. The allocation controls are meaningful only for a distributor that has child dealers.

**Walkthrough (distributor).**
1. Sidebar → **My Network**.
2. **My stock** at the top lists the items in your distribution store (each with quantity) — the pool you allocate from. If empty, you're told to request stock from Seeka first.
3. **Dealer requests** lists open requests from your dealers; click **Fulfil from my stock** to satisfy one.
4. **Your vehicles** lists VIN units you can send down: pick a dealer in the **Allocate to…** box and click **Allocate** — it goes in transit to that dealer.
5. **My dealers & their stock** shows a card per child dealer (name, code, city, items held). Click **View** to open that dealer at `/portal/network/<id>`.

**Things to check.**
- A non-distributor dealer sees "No dealers under your distribution yet."
- Allocating a vehicle moves it to that dealer's incoming stock (the child dealer then confirms receipt).

---

## My Requests — `/portal/requests`

**What it is.** All your stock requests and returns, in tabs. Core tabs: **My requests**, **From Seeka**, **Returns & replacements**. Extra tabs appear by situation: **From my distributor** (if you have one), and for a distributor: **To my dealers** and **Dealer returns**.

**Why it matters.** This is the dealer's ordering inbox/outbox and the return workflow.

**Who can see it.** Dealer logins only.

**Walkthrough — raise a request.**
1. Sidebar → **My Requests**.
2. The **My requests** tab lists what you've asked for. Click **Raise a request** (or go to `/portal/requests/new`). Dealers request **Spare Parts** and **Accessories** only — vehicles come by allocation, not request.
3. Pick the **Spare Parts** or **Accessories** tab, choose an item (it shows price and "In stock at Seeka" green, or "out of stock — can still request" amber; plus "You hold N" / "N on the way" badges if relevant), and set a **Qty**. Add more lines with **Add part / Add accessory**.
4. Set **Priority** (Low / Normal / High / Urgent), optional **Needed by**, **Purpose**, **Remarks**.
5. Click **Submit request**. A toast confirms "Request raised — Seeka Motors will review it".

**Walkthrough — other tabs.**
- **From Seeka** — what Seeka has allocated to you.
- **From my distributor** — allocations from your distributor (only if you have one).
- **To my dealers** (distributor) — stock you've sent to your dealers, in transit until they confirm; button **Allocate to a dealer**.
- **Dealer returns** (distributor) — returns your dealers sent you to review/escalate to Seeka or decline.
- **Returns & replacements** — returns you raised; button **Raise a return**. Click a reference for the full timeline.

**Things to check.**
- The top-right button changes with the tab (**Raise a return** on Returns, **Allocate to a dealer** on To-my-dealers).
- Distributor-only tabs (**To my dealers**, **Dealer returns**) do **not** appear for a plain dealer.
- You see only your own requests/returns.

---

# Dealer Portal — "My CRM"

> The **My CRM** group is the same CRM that Seeka staff use, but a dealer login is locked to its own dealership's data. A dealer sees only its own leads, follow-ups, test drives, bookings, customers and tickets, and its own performance and analytics — never another dealer's, and never Seeka-wide totals.

---

## Overview — `/crm`

**What it is.** The CRM home: a "CRM" header, your monthly target card, and an overview of what needs action across the customer journey.

**Why it matters.** The dealer's CRM dashboard, reshaped to their scope.

**Who can see it.** Dealer logins (and CRM-enabled staff; the data is scoped per login).

**Walkthrough.**
1. Sidebar (My CRM) → **Overview**.
2. Read the **target card** at the top (your monthly target progress).
3. Scroll the overview sections — action items, the customer journey, and bookings-to-delivery.

**Things to check.**
- Numbers reflect only your dealership.

---

## My Leads — `/crm/leads`

**What it is.** Every inquiry assigned to you, tracked to conversion. Header **Leads**, action **Capture Lead**.

**Why it matters.** The dealer's sales funnel starts here; dealers also accept/reject leads routed to them.

**Who can see it.** Dealer logins (scoped to their leads).

**Walkthrough.**
1. Sidebar → **My Leads**.
2. Read the stat cards: **Total leads**, **Awaiting acceptance** ("accept or reject within 24h"), **Hot** (with warm/cold sub), **Delivered (won)**.
3. Use **Search name / mobile / lead…** to filter; use the **Awaiting acceptance** chip to show only leads needing a decision.
4. Each row has a row menu: **Open lead**, **Customer 360**, **Copy mobile**, **Delete lead**. Open a lead to accept/reject, log activity, or convert.
5. Click **Capture Lead** (top right) to add a new one at `/crm/leads/new`.
6. A lead's origin badge reads **Dealer** (you created it) or **Seeka**.

**Things to check.**
- You only see leads for your dealership.
- "Awaiting acceptance" leads can be accepted/rejected (the 24h window).

---

## Follow-ups — `/crm/follow-ups`

**What it is.** A queue of follow-up reminders so no qualified lead is forgotten.

**Why it matters.** Keeps the dealer chasing warm leads on time.

**Who can see it.** Dealer logins (scoped).

**Walkthrough.**
1. Sidebar → **Follow-ups**.
2. Toggle **List** / **Calendar** view (top).
3. Filter by scope buttons: **Due today**, **Overdue**, **All pending**, **Done**, **All**.
4. On a pending item, click **Done** to complete it, or the note button to add a note ("kept on the lead's history") then **Save note**.
5. Use the action on the right to add a follow-up.

**Things to check.**
- Overdue items are clearly flagged.
- Completing one moves it out of the pending scopes.

---

## Test Drives — `/crm/test-drives`

**What it is.** Scheduled test drives and their conversion to bookings. Header reads **Test Drive & Follow-Up**.

**Why it matters.** Test drives are a key conversion step in the funnel.

**Who can see it.** Dealer logins (scoped).

**Walkthrough.**
1. Sidebar → **Test Drives**.
2. The top shows a test-drive dashboard; below is the list.
3. On a row, use **Open lead (complete / reschedule)** to act on it via its lead, or **All test drives calendar** to jump to the follow-ups calendar.

**Things to check.**
- Only your dealership's test drives appear.
- A test drive without a linked lead is view-only (the "open lead" action is hidden).

---

## Bookings — `/crm/bookings`

**What it is.** The booking-to-delivery pipeline: KYC, payment & finance, insurance, registration, PDI, handover. Action **New Booking**.

**Why it matters.** This is where a confirmed sale is managed end to end.

**Who can see it.** Dealer logins (scoped).

**Walkthrough.**
1. Sidebar → **Bookings**.
2. Read the KPI cards: **Total bookings**, **Confirmed**, **In progress**, **Ready for delivery**, **Delivered**, **Balance pending**.
3. View the **Booking to delivery pipeline** and **Recent bookings**.
4. Filter the table by clicking a stage KPI or the **Balance pending** card; click **Show all** to clear the filter.
5. Row menu: **Open booking**, **Customer 360**, **Raise support ticket**.
6. Click **New Booking** (top right) to start one at `/crm/bookings/new`.

**Things to check.**
- Only your bookings are listed.
- Opening a booking lets you edit and advance it through the stages.

---

## Customers — `/crm/customers`

**What it is.** The CRM customer list ("Customer 360"). Action **Add customer**.

**Why it matters.** The dealer's CRM customer book (related to, but broader than, the portal's My Customers — here it includes prospects and booked customers).

**Who can see it.** Dealer logins (scoped). The **Review duplicates** button is a central-team tool and does **not** show for a dealer login.

**Walkthrough.**
1. Sidebar (My CRM) → **Customers**.
2. Read the cards: **Total customers**, **Not booked yet**, **Booked**, **Bought**, **New this month**, **Details incomplete**.
3. Search **name / mobile / email / city**; filter by stage. (The "All dealerships" filter is only meaningful to central staff — a dealer is fixed to their own.)
4. A row shows a stage badge: **Not booked yet**, **Booked**, **Bought**; an **Incomplete** badge flags missing email/mobile/PIN.
5. Row menu: **Customer 360**, **Raise support ticket**, **Copy mobile**.
6. Click **Add customer** (top right) to create one.

**Things to check.**
- A dealer login does **not** see the **Review duplicates** button.
- Only your dealership's customers show.

---

## Support Tickets — `/crm/complaints`

**What it is.** Every customer issue, query or request — before purchase, at booking/delivery, and after. Actions: **Customer support form** (opens the public form in a new tab) and **Raise ticket**.

**Why it matters.** The dealer's after-sales/support queue with SLA tracking.

**Who can see it.** Dealer logins (scoped).

**Walkthrough.**
1. Sidebar → **Support Tickets**.
2. Read the KPI cards: **Open tickets**, **No reply yet**, **Past SLA**, **Waiting**, **Resolved**, **Rating**.
3. Search **ticket, customer, mobile**.
4. Row menu: **Open ticket**, **Customer 360**, **Start working** (on OPEN/REOPENED tickets), **Raise another for this customer**.
5. Click **Raise ticket** to create one at `/crm/complaints/new`.

**Things to check.**
- SLA flags ("No reply yet", "Past SLA") are visible.
- Only your dealership's tickets appear.

---

## My Performance — `/crm/performance`

**What it is.** Leads, test drives, bookings and deliveries against your monthly target. Header **Dealer Performance**.

**Why it matters.** Shows the dealer how they're tracking to target.

**Who can see it.** Dealer logins (scoped to their own numbers).

**Walkthrough.**
1. Sidebar → **My Performance**.
2. Review the funnel metrics (leads → test drives → bookings → deliveries) against the monthly target.

**Things to check.**
- Numbers are **yours only**, not a Seeka-wide leaderboard.

---

## My Analytics — `/crm/dealer-analytics`

**What it is.** A deeper analytics view — funnel, targets, salespeople, bookings and tickets. Header **Dealer Analytics**.

**Why it matters.** The dealer's self-service analytics.

**Who can see it.** Dealer logins (scoped to their own dealership).

**Walkthrough.**
1. Sidebar → **My Analytics**.
2. Explore the funnel, target progress, salespeople breakdown, bookings and tickets.

**Things to check.**
- A dealer sees only their own dealership's analytics — not every dealership.

---

## Settings — `/crm/settings`

**What it is.** CRM settings. Header **CRM Settings**. Tabs a dealer sees: **Team & logins**, **Lead sources**, **Lead assignment**, **Email (SMTP)**. (Central-only tabs like **Lead routing**, **Price master** and **Customer messages** are reserved for Seeka staff.)

**Why it matters.** Lets a dealer manage their own team logins and basic CRM setup.

**Who can see it.** Dealer logins (limited tabs).

**Walkthrough.**
1. Sidebar → **Settings**.
2. Open **Team & logins** to see/manage your dealership's CRM users.
3. Check **Lead sources**, **Lead assignment** and **Email (SMTP)**.

**Things to check.**
- A dealer should **not** see the central-only tabs (Lead routing, Price master, Customer messages).
- Anything changed here affects only your dealership.

---

## Privacy checks (do these as the dealer login)

Run these explicitly — they are the reason the portal exists:

1. **No Seeka cost data.** Nowhere in My Stock, Shop, Account or any CRM screen should you see Seeka's **cost / purchase price** for a vehicle or part. You only see your selling prices and catalogue prices.
2. **No vouchers / internal ledger.** The **Account** page shows only Received / Sold / Returned rows with a running balance — **no accounting vouchers, journal entries or Seeka ledgers**.
3. **Only your own data.** Leads, customers, bookings, tickets, stock, warranties, requests and analytics are all limited to **your** dealership. Try to confirm you cannot reach another dealer's records.
4. **Aadhaar is masked.** When a customer's Aadhaar shows (e.g. the customer picker on Sell/Deliver), only the **last 4 digits** appear (••••  •••• 1234) — never the full number.
5. **Central-only tools are hidden.** No **Review duplicates** button on CRM Customers; no central-only tabs on CRM Settings; distributor-only tabs appear only for distributor logins.
6. **Quantity caps hold.** On Sell and Return you cannot exceed what you hold — over-typing snaps back to the max and turns amber ("max N").
