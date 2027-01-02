# Seeka Motors — Tester's Flow Guide

*A complete, plain-English walkthrough of every screen in the app, organised exactly like the left sidebar. Written for a QA tester who is new to the product. For each screen: **what it is, why it matters, who can see it, a step-by-step flow, and what to check.***

---

## Contents

1. **Getting Started — Read Me First** (logins, roles, global things to test)
2. **Dashboards / Requests / My Workspace**
3. **Stock**
4. **Manufacturing**
5. **Stock Trade** (buying & direct customers)
6. **CRM** (central / network)
7. **Dealership (DMS)** — vehicles, dealers, parts, transporters
8. **Service & Workshop + Warranty Management**
9. **Dealer Portal** (what a dealer login sees)
10. **Settings (Admin)** — users, departments, role access

> Tip: test as **admin** (`admin@nexterp.app` / `admin123`) for sections 2–8 and 10, and as a **dealer** (`dealer1@seeka.test` / `dealer123`) for section 9.

---



<div style="page-break-after: always;"></div>

---

# Getting Started — Read Me First

Welcome! This guide walks you through **every screen in Seeka Motors**, in the same order they appear in the left-hand sidebar. You don't need to know anything about the product in advance — each screen tells you **what it is, why it exists, how to use it step-by-step, and what to check**.

Seeka Motors is software for an **electric-vehicle dealer network**. The factory builds scooters, stock moves to dealers, dealers sell to customers, and everything after the sale (warranty, service) is tracked too. The app has one login that shows different menus depending on **who you are**.

---

## 1. How to log in

1. Open the app in your browser (ask the team for the link — locally it's `http://localhost:3000`).
2. You'll land on a **Login** page. Type the email and password, click **Sign in**.

**Test logins:**

| Who | Email | Password | What they see |
|---|---|---|---|
| **Admin** (Seeka head office) | `admin@nexterp.app` | `admin123` | **Everything** — all sidebar groups. Use this for most testing. |
| **Dealer 1** | `dealer1@seeka.test` | `dealer123` | Only the **dealer portal** (My Dealership + My CRM), scoped to their own shop. |
| **Dealer 2** | `dealer2@seeka.test` | `dealer123` | Same portal, a **different** dealer's data. Use this to check one dealer can't see the other's data. |

> If a dealer login doesn't exist yet, ask the team to run the dealer-user seed. The two dealer logins are deliberately separate so you can test **data isolation** (Dealer 1 must never see Dealer 2's vehicles, customers, or stock).

---

## 2. Why the menu changes per person

This is the single most important thing to understand, because it explains a lot of "why can't I see X?" moments:

**Department → Role → Role-Access matrix → what the sidebar shows.**

- Every user belongs to a **Department** (set in Settings).
- The department gives them a **Role** (e.g. Director, Production, Accounts, Dealer).
- An admin can tick/untick, in **Settings → Role Access**, which **areas** and **features** each role can see, and who can **approve** things.
- The sidebar then only shows the groups/screens that role is allowed to open.

So:
- **Admin** sees all groups.
- A **Production** user sees Manufacturing and a limited Stock view, but not the accounting ledger.
- A **Dealer** login sees *only* the portal — never the internal Seeka screens.

The full explanation is in the **Settings (Admin)** section at the end of this guide. If a screen below says "Who can see it: …", that's the gate.

---

## 3. How the sidebar is organised

Groups you'll see as **admin** (each is a collapsible heading):

- **Dashboards** — the at-a-glance numbers (home + four deep dashboards).
- **Requests** — your approvals inbox (maker-checker).
- **Stock** — items, warehouses, stock movements, ledgers.
- **Manufacturing** — BOMs, work orders, finished goods.
- **Stock Trade** — buying (suppliers, POs, receipts) and direct customers.
- **CRM** — leads, bookings, the whole sales funnel (central view).
- **Dealership** — vehicles, dealers, parts, transporters, allocation.
- **Warranty Management** — plans, claims, eligibility.
- **Settings** — users, departments, role access (admin only).

Groups a **dealer** sees instead: **My Dealership** and **My CRM** only.

> A few groups are **hidden on purpose** right now (Accounts, Service & Workshop) — they're fully built but parked. Where a screen is hidden, this guide says so and tells you the URL to reach it directly.

---

## 4. Things to test on (almost) every screen

These patterns repeat everywhere. Keep them in the back of your mind on each page:

1. **Green stock + quantity cap (NEW — test this carefully).** Any form that *moves stock out* (allocate to a dealer, sell, return, issue parts, register a vehicle from a finished good) now shows the **available quantity in green text** under the item, e.g. *"8 in stock — you can issue up to 8"*. If you try to type **more than that**, the box turns **amber**, shows **"max 8"**, and snaps the number back down. You should **not** be able to move more than exists. Try to break it — type a huge number, paste a big value, use the up-arrow spinner. It must always clamp, and the server must also refuse (no negative stock).
2. **Draft → Submit → Approve.** Many documents (purchase orders, allocations, claims) start as a **Draft**, get **Submitted/Raised**, then need someone to **Approve** before anything actually happens. Check the status label changes at each step.
3. **Maker-checker / approvals.** When you raise something that needs approval, it appears in the approver's **Requests → My Inbox**. Check it shows up there and that approving it completes the action.
4. **Empty states.** Open a fresh screen with no data — it should show a friendly message and usually a **"Create"** button, not a blank page or an error.
5. **Validations.** Try to save with required fields blank — it should stop you with a clear message, not crash.
6. **Confirm dialogs.** Deleting or cancelling should ask "are you sure?" first.
7. **Permissions & privacy.** Log in as a **dealer** and confirm you **cannot** see Seeka's cost, purchase prices, vouchers, ledgers, or other dealers' data. Sensitive IDs like **Aadhaar** should be masked (only last 4 digits).
8. **Money & counts look right.** When you add a line, totals should update; stock counts should go down when you issue and up when you receive.

---

## 5. How to report what you find

For each issue, note:

- **Screen** (sidebar name + the page you were on)
- **Login used** (admin / dealer1 / dealer2)
- **Steps** to make it happen (1, 2, 3…)
- **What you expected** vs **what actually happened**
- A **screenshot** if you can

> Tip: a "bug" is when the app does the wrong thing. A "question" is when you're unsure what's *supposed* to happen — both are worth writing down.

---

## 6. A good first run-through (end-to-end)

If you want to see the whole story once before testing screen-by-screen, do this happy path as **admin**:

1. **Manufacturing → Work Order** — build a batch of a scooter model (receive the finished units).
2. **Manufacturing → Finished Goods** — confirm the "In stock" count went up.
3. **Dealership → Vehicles → New Vehicle** — register some units to a dealer (watch the green stock cap).
4. Open one vehicle → walk the lifecycle: **Allocate → Dispatch → Receive → PDI → Deliver**.
5. **CRM → Leads** — create a lead, turn it into a **Booking**.
6. Log in as **Dealer 1** — check **My Stock**, sell a unit, and confirm you only see your own data.
7. **Warranty Management → Warranty Claims** — raise a claim and approve it.

Then come back and go group-by-group using the sections that follow.

---

*Now continue to the sections below — they follow your sidebar top to bottom.*


<div style="page-break-after: always;"></div>

---

# Dashboards

> The Dashboards group is where you see the big picture at a glance — money, stock, production, vehicles and dealers, all drawn live from the system. Everyone lands on the **Overview** home when they log in; the deeper dashboards (Inventory, Manufacturing, Vehicle Lifecycle, Dealer & Aftersales) are for managers and owners who want the detail. As the **admin** you can see all of them.

## Overview — `/`

- **What it is:** The home page you land on right after logging in. It greets you by name and shows your top numbers.
- **Why it matters:** It's the first thing everyone sees every day — the quick health check of the whole business (or, for a staff member, of their own area).
- **Who can see it:** Everyone, once logged in. The page **reshapes itself per role**: an admin or a read-only "viewer" gets the full company cockpit; a Sales, Purchasing, Stock or Accounts staff member gets a slimmed-down home tuned to their job.
- **Walkthrough:**
  1. Log in as admin. You arrive here automatically, or click **Overview** (the top item in the **Dashboards** group in the left sidebar).
  2. At the top you see a big greeting: **"Welcome back, [your first name]. Your network, live."** On the right is a **Refresh** button.
  3. Below the greeting, as admin, you see a row of four money cards: **Stock Value**, **Cash + Bank**, **Receivables** and **Payables**. The Receivables card shows a small line underneath such as "₹… overdue · 2 invoices", or "Nothing overdue" if all is paid.
  4. Next is a row with two more cards — **Sales · this month** and **Purchases · this month** — beside four small count chips: **Items**, **Open sales orders**, **Open purchase orders** and **Work orders running**.
  5. At the bottom are charts (a monthly trend, a cash trend, and stock by warehouse).
  6. Click any card or chip — for example **Stock Value** — and it jumps you straight to the matching page (here, the Inventory & Supply dashboard).
  7. Click **Refresh** to re-pull the latest numbers; the button spins while it loads.
- **Things to check:**
  - The greeting shows your real first name, not "there".
  - Every card and chip is clickable and lands on the right page (Items → the items list, Open sales orders → sales orders, etc.).
  - **Refresh** spins briefly and the numbers stay the same or update — it should not error.
  - On a fresh/empty system the numbers show ₹0 or 0 rather than breaking.
  - If you can test with a non-admin login (e.g. a Sales user), the home looks different: a tagline like "Your sales, live." and only sales-related cards. That's expected.

## Inventory & Supply — `/dashboards/inventory`

- **What it is:** A deep dashboard on stock — what you have, what's free, what's aging, what's coming in, and (if you have buying/selling access) the purchasing and sales flow around it.
- **Why it matters:** It answers "what have I got, what's free to sell or build with, and what needs ordering" on one screen.
- **Who can see it:** Anyone with **Stock** access. The extra **Stock Trade** section and the purchase/sales breakdowns only appear if the person also has **Buying** and/or **Selling** access. As admin you see everything.
- **Walkthrough:**
  1. In the sidebar, under **Dashboards**, click **Inventory & Supply**.
  2. The page header reads **"Inventory & Supply — Live inventory health, what's coming in, and what needs action."**
  3. The top band shows the stock health cards: **Total stock value**, **Physical stock**, **Available**, and **Allocated / held**. A second row adds **Low stock**, **Incoming**, **Pending stock entries** and **This month movement**.
  4. Below that, two boxes: **Needs attention** (items below their reorder level, each with on-hand / reorder-level numbers and a coloured "order N" or "on PO" tag) and **Reports & registers** (quick links: Items, Stock Balance, Stock Ledger, Low Stock, Reconciliation, Stock Entry, Item Requests).
  5. Next comes a **Stock insights** section with three small charts: **Stock composition** (Available / Allocated / Held), **Stock ageing by value**, and **Reservations by purpose** — plus a **Recent stock activity** list showing the latest movements (each with a green down-arrow for stock in or an amber up-arrow for stock out).
  6. If you have buying/selling access, scroll to the **Stock Trade** section: purchasing and sales KPIs, trend charts, top suppliers/customers, and order-status breakdowns.
  7. Click any card, chart bar, or list row to jump to the matching page (e.g. **Low stock** → the low-stock report, a recent-activity row → that item, the voucher number → that document).
- **Things to check:**
  - The four health cards add up sensibly: Available should equal Physical minus Allocated minus Held.
  - **Needs attention** either lists low-stock items or shows the green "Every tracked item is above its reorder level." message when there's nothing to flag.
  - The three insight charts show an empty message ("No stock on hand yet.", "No aged stock yet.", "Nothing committed right now.") when there's no data, rather than a blank box.
  - **Recent stock activity** shows "No stock movements yet." on an empty system.
  - The **Stock Trade** section appears for admin; confirm it is hidden for a Stock-only user who has no buying/selling access.
  - All the **Reports & registers** links open the right pages.

## Manufacturing — `/dashboards/manufacturing`

- **What it is:** A dashboard on the production floor — work orders, material shortages, build demand and finished goods.
- **Why it matters:** It tells the factory manager what's being built, what's stuck waiting on parts, and how much is ready to ship.
- **Who can see it:** Anyone with **Manufacturing** access (admin included).
- **Walkthrough:**
  1. Under **Dashboards**, click **Manufacturing**.
  2. The header reads **"Manufacturing — Production pipeline, material shortages, build demand & finished goods."**
  3. Four cards at the top: **In process** (work orders on the floor), **Units produced** (with "N rejected in QC" underneath), **Material to procure** (a money figure, with "N plans short"), and **Finished goods** (how many products are in stock "of N products").
  4. A **Production pipeline** strip shows five stages side by side: **Plans**, **Released**, **WO not started**, **WO in process**, **Completed**. Each is clickable.
  5. Three panels follow: **First-pass yield** (a dial gauge, coloured by quality band — Excellent / Good / Watch / Investigate), **Work orders by status** (bar chart: Completed / In process / Not started), and **Finished-goods coverage** (In stock / Out of stock).
  6. At the bottom, two cards: **Plans needing procurement** (a list of plans short on material, each with a money value and a "View all" link) and **Build requests & finished goods** (three mini-stats — Build requests, Units to build, Awaiting — plus a short list of top finished products).
  7. Click a pipeline stage, a bar, or a list row to jump to the related page (work orders, production plans, material-planning runs, finished goods, etc.).
- **Things to check:**
  - **First-pass yield** shows "No units inspected yet." when nothing has been made, and a coloured dial once there's production.
  - **Plans needing procurement** shows the green "No material shortages — everything is buildable." line when nothing is short.
  - The pipeline numbers make sense left to right (Plans ≥ Released, etc.).
  - "Units produced" and "rejected in QC" match what the work orders recorded.
  - Every stage, bar, and "View all" link navigates correctly.
  - On an empty system the charts show their "No work orders yet." / "No finished products yet." messages.

## Vehicle Lifecycle — `/dashboards/vehicles`

- **What it is:** A dashboard following each vehicle from factory stock, through transit and dealers, to delivery and service — and a map of where the fleet is.
- **Why it matters:** It shows how many vehicles you own, how many are moving, how many are sold, and whether any are sitting too long (aging).
- **Who can see it:** Anyone with **Dealership (DMS)** access (admin included).
- **Walkthrough:**
  1. Under **Dashboards**, click **Vehicle Lifecycle**.
  2. The header reads **"Vehicle Lifecycle — From stock to delivery to service — and where the fleet is."**
  3. Four cards: **Vehicles** (total, with "N in stock"), **In pipeline** (allocated · in transit · at dealer), **Delivered** (with the ₹ value sold), and **Inventory value** (cost of unsold stock).
  4. A **Vehicle lifecycle** bar funnel shows the seven stages (e.g. At Warehouse, Allocated, In Transit, At Distributor, At Dealer, PDI Passed, Delivered). Beside it, **Distribution by status** groups those into four buckets: In Warehouse, In Transit, At Showroom, Delivered.
  5. A **Deliveries · last 6 months** trend chart.
  6. A **Stock aging (FIFO)** card with three figures — **Oldest in stock** (days), **Avg age**, and a count of vehicles older than the aging threshold (shown in amber if any) — plus a short list of the oldest vehicles by VIN.
  7. At the bottom: a **Vehicles in the field by state** India map, and a **Recent movements** list showing recent VINs with their current stage as a pill.
  8. Click a card, an aging-queue row (VIN), or a map state to drill in.
- **Things to check:**
  - The four cards reconcile: in-stock + in-pipeline + delivered roughly accounts for the total.
  - The lifecycle funnel shows all stages; the "Distribution by status" donut/bars only show buckets that actually have vehicles.
  - **Stock aging** turns the over-threshold count amber when vehicles are aging, and shows "No vehicles in stock." when empty.
  - The India map shows "No vehicles placed with dealers yet." on an empty system instead of a blank map.
  - **Recent movements** shows "No activity yet." when there's nothing, and real VINs + stages otherwise.

## Dealer & Aftersales — `/dashboards/network`

- **What it is:** A dashboard on the dealer network — how many dealers, where they are, who's selling most, and the aftersales workload (job cards, warranties, recalls).
- **Why it matters:** It shows how the sales network is performing and whether service, warranty and recall work is piling up.
- **Who can see it:** Anyone with **Dealership (DMS)** access (admin included).
- **Walkthrough:**
  1. Under **Dashboards**, click **Dealer & Aftersales**.
  2. The header reads **"Dealer & Aftersales — Dealer network, where your sales are, and top performers."**
  3. Four network cards: **Dealers & distributors** (active, "N on record"), **Vehicles assigned** (allocated across the network), **Delivered** (with ₹ sold), and **Open demand** (requested, not yet fulfilled).
  4. An **Aftersales** strip of four cards: **Open job cards** ("N awaiting QC"), **Active warranties** ("N expiring ≤ 90 days"), **Open recalls** ("N vehicles affected"), and **Delivered value**.
  5. A **Deliveries through dealers · last 6 months** trend chart beside a **Network fleet status** bar chart (In pipeline / Delivered / Open demand).
  6. At the bottom: a **Dealer network by state** India map, and a **Dealer leaderboard** ranking dealers by ₹ delivered (top three get gold/silver/bronze number badges).
  7. Click any card, bar, map state, or leaderboard row to drill into job cards, warranties, recalls, dealers or allocation.
- **Things to check:**
  - **Open recalls** turns red when any recall is open; **Active warranties** shows the "expiring ≤ 90 days" count.
  - The leaderboard lists real dealers ranked by value, or "No sales through dealers yet." when empty.
  - The map shows "No dealer locations with a state set yet." on an empty system.
  - The **Network fleet status** bars (In pipeline / Delivered / Open demand) match the card numbers above.
  - Every card and row links to the correct page.

# Requests

> The Requests group is your **inbox for getting things done across teams**. You can ask another team to do something, approve documents that are waiting on your sign-off, and track everything you've raised. This is the maker/checker hub: makers raise requests, checkers approve them.

## My Inbox — `/approvals`

- **What it is:** Your personal inbox of requests and approvals — things waiting on you, things you raised, and things you've already decided.
- **Why it matters:** It's how work moves between teams (e.g. Sales asks Store to check stock) and how document sign-offs (like a Purchase Order or a Bill of Materials) get approved before they go live.
- **Who can see it:** Everyone (admin included). What appears inside depends on who raised what and who it's assigned to.
- **Walkthrough:**
  1. In the sidebar, under **Requests**, click **My Inbox**.
  2. The header reads **"Requests & Approvals — Ask another team to do something, approve what's waiting on you, and track what you raised."** On the right is a **New Request** button.
  3. There are three tabs: **Waiting on me** (with an amber count badge if any), **My requests**, and **History**.
  4. **Raise a request:** click **New Request**. You go to a short form titled "New request". Fill in **What do you need?** (e.g. "Please check battery stock before Friday"), an optional **Details** box, and pick a **Send to** target — either a team (Production, Store / Inventory, R&D, Sales, Finance / Accounts, CRM, Director, Super Admin) or a specific person. Click **Send request**. It returns you to the inbox and the request lands in that team's or person's **Waiting on me** tab. (Click **Cancel** to back out.)
  5. **Approve what's waiting:** open the **Waiting on me** tab. Each row shows a coloured badge (a violet **Request** badge for a team ask, or a document-type badge like *Purchase Order*), who it's from, who it's to, and the time.
     - For a plain **Request**, the buttons are **Create it** (if it can be turned into a document), **Forward** (send to another team/person), **Decline** (opens a dialog for an optional reason), and **Fulfil** (marks it done).
     - For a **document approval**, the buttons are **Reassign**, **Reject** (opens a dialog for an optional reason — the requester can edit and resubmit), and **Approve**.
  6. **Track what you raised:** open the **My requests** tab. Each row shows a status pill — for requests: **Open / In progress / Fulfilled / Declined / Cancelled**; for document approvals: **PENDING / IN_PROGRESS / APPROVED / REJECTED / CANCELLED**. A rejected/declined request offers a **"Raise again →"** link.
  7. **See your decisions:** open the **History** tab. It lists what you've decided, each tagged **You approved / You fulfilled / You rejected / You declined** with the time and any note.
- **Things to check:**
  - The **Waiting on me** count badge matches the number of rows in that tab.
  - **New Request** requires both a "What do you need?" line and a "Send to" target — the **Send request** button stays disabled until both are filled.
  - After sending a request it appears in **My requests** as **Open**, and (if you sent it to yourself/your own team as admin) also under **Waiting on me**.
  - **Approve** and **Fulfil** move the row out of "Waiting on me" and into **History**.
  - **Reject** and **Decline** each open a dialog; the reason box is optional and the requester is notified.
  - **Forward / Reassign** opens a chooser of teams and people; picking one moves the item to them.
  - Empty states read correctly: "Nothing waiting on you. 🎉", "You haven't raised anything yet…", and "You haven't decided any requests yet."

# My Workspace

> My Workspace is a staff member's own corner of the system — their team (department) and the people and store that go with it. It's meant for regular staff, not administrators.

## My Department — `/account/department`

- **What it is:** A read-only page showing the team you belong to: its name, access level, store, manager, coordinator and members.
- **Why it matters:** It tells each staff member who's on their team, who leads it, and which store/warehouse their team works from — and reminds them that their system access comes from the team they're on.
- **Who can see it:** Internal staff (non-admin roles). **Note the gating:** the entire **My Workspace** group is hidden from administrators in the sidebar, so when you're logged in as **admin you will NOT see "My Department" in the left menu.** To test this screen, either type the address `/account/department` into the browser, or log in as a normal (non-admin) staff member who is assigned to a department.
- **Walkthrough:**
  1. Reach the page: as a non-admin staff member, click **My Department** under **My Workspace**; as admin, type `/account/department` in the address bar.
  2. The header reads **"My Department — Your team and its members."**
  3. If you are not on a team, you see a centred empty card: **"You're not on a team yet"** with a note to ask an administrator to add you. (An admin viewing the page by URL will often see this, since admins usually aren't assigned to a department.)
  4. If you are on a team, a banner card shows the team photo (or a coloured gradient), the **team name**, an **"[access level] access"** badge (e.g. "Operations access"), a **Disabled** badge if the team is switched off, the **member count**, and the team's **store/warehouse** name if one is set.
  5. A **Team leads** card shows the **Manager** (crown icon) and the **Coordinator** (or a dashed "No coordinator assigned" box if there isn't one). Your own row is tagged **You**.
  6. A **Members** card lists everyone else on the team, each with their name, email, and an access-level tag; your own row is tagged **You**. If there's no one else it says "No other members yet."
- **Things to check:**
  - Confirm the sidebar gating: as admin, **My Department does not appear** under My Workspace; as a non-admin staff member it does.
  - For a staff member with no team, the "You're not on a team yet" empty card shows (no crash).
  - For a staff member on a team, the banner shows the correct team name, access-level badge, member count and store.
  - The **Manager** and **Coordinator** show the right people; a team without a coordinator shows the dashed "No coordinator assigned" box.
  - Your own row is marked **You** wherever you appear (leads or members).
  - The member count in the banner matches the number of people actually listed (leads + members).


<div style="page-break-after: always;"></div>

---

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


<div style="page-break-after: always;"></div>

---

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


<div style="page-break-after: always;"></div>

---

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


<div style="page-break-after: always;"></div>

---

# CRM (Central / Network)

> The CRM is where Seeka tracks every customer from first enquiry all the way to a delivered vehicle. The journey is: a **Lead** comes in (website, ad, walk-in or typed in by staff) → it is **routed to a dealer** → the dealer accepts it and works it (calls, follow-ups, a **test drive**, a quote) → the lead becomes a **Customer** → a **Booking** is raised and moved through KYC, payment, insurance, registration and PDI to **delivery**. **Support Tickets** cover any issue along the way.
>
> **Strict role access — read this before you start.** You are logging in as **admin**, which is the **Seeka central ("Seeka/admin") view**: you see every dealer, every lead, every booking across the whole network. Other logins see less: a **sales manager** (region level) sees only the dealers they look after; a **dealer** login sees only its own dealership. Three screens are **central-only** no matter what — **Lead Routing**, **Network Coverage** and **CRM Settings** (a non-central user who opens those URLs gets a polite "managed by the Seeka central team" note instead of the page). Keep this in mind for the "permission scoping" checks at the end of each screen.

---

## Overview — `/crm`

- **What it is:** The CRM home / command centre. A single page you read top to bottom: what needs action right now, the key numbers, the customer journey, the booking-to-delivery pipeline, today's work, and (for you as central) the dealer network leaderboard and a map of leads across India.
- **Why it matters:** It is the fastest way to see whether anything is falling through the cracks and to jump straight to it.
- **Who can see it:** Everyone in the CRM. What it shows is scoped to the login — as admin you see the whole network ("Your whole dealer network at a glance").
- **Walkthrough:**
  1. Open **CRM** in the sidebar (lands on `/crm`).
  2. At the top, if you have a personal target, a **My target** card shows first.
  3. Use the period dropdown (top right) — **Last 7 / 30 / 90 / 365 days** — to change the window.
  4. Read the **Needs your attention** card. Open items appear as coloured tiles (e.g. unassigned leads, awaiting acceptance, follow-ups, KYC, loans, handover, complaints); click any tile to go to the filtered list. When nothing is pending it shows "All caught up".
  5. Below that: six **key number** cards (New leads, Hot leads, Test drives, Bookings, Delivered, Open tickets) — each is a link.
  6. **Customer journey — from enquiry to delivery** shows how far recent leads have got.
  7. **Booking to delivery** shows the pipeline; click a stage to open bookings at that stage.
  8. The three cards **Today's test drives**, **Follow-ups due** and **Latest activity** each have a "View all" link and clickable rows.
  9. As central you also get a **Dealer leaderboard**, **Leads across India** map, and a **Where leads come from** chart.
  10. The **Jump to** chips at the bottom link to every CRM screen (central-only chips only appear for central/region).
- **Things to check:**
  - **Happy path:** changing the period reloads every number; attention tiles and KPI cards all navigate to the right filtered screen.
  - **Empty states:** with no data, "Needs your attention" says "All caught up", the Today cards show "No test drives today / No follow-ups due" (the test-drive card offers a **Schedule one** link), and Latest activity says "Nothing yet."
  - **Permission scoping:** as admin you see the network section (leaderboard, map, sources) and the central-only jump chips (Routing, Coverage, Settings). A dealer login should not see the network section or those chips.

---

## Leads — `/crm/leads`

- **What it is:** The list of every enquiry. The top of the lead lifecycle.
- **Why it matters:** Every sale starts here. This is where you capture a lead, watch it get routed to a dealer, and follow it to conversion.
- **Who can see it:** Everyone; scoped. As admin you see all leads. A sales manager sees only their dealers' leads; a dealer sees only its own.
- **Walkthrough:**
  1. Top-right button **Capture Lead** opens `/crm/leads/new`.
  2. **Create a lead:** fill the **Customer** card — Name*, Mobile*, Alternate mobile, Email*, City, State, a consent checkbox ("Customer agrees to updates on email and WhatsApp"), and **PIN code*** (this drives automatic dealer routing). Then the **Inquiry** card — Source, Campaign, Interested model (model picker), Purchase timeline, Priority (Normal/High), Message. Click **Capture lead**. A toast confirms where it went (a dealer name, or "unassigned queue"). If the mobile matches an existing customer, a note says the enquiry was added to their history.
  3. Back on the list, use the **search box** (name / mobile / lead) and the dropdowns: **status**, **brought in by** (Seeka vs Dealership), **channel** (Added manually / Website / Meta ads), and **converted** (Not converted / Converted to customer). There are quick chips too: **Unassigned** (central only), **Awaiting acceptance**, and **My leads** (non-central).
  4. Click any row to open the lead. The **... row menu** offers Open lead, Customer 360, Copy mobile, and **Delete lead**.
  5. **Open a lead** (`/crm/leads/[id]`): the KPI strip shows Status, Lead score, Temperature, Dealer and Salesperson. On the left is the lead's detail and Vehicle interest; on the right is **Manage lead** (Status, Temperature, Dealer, Salesperson — changes save as soon as you pick) and tabs: **Activity, Follow-ups, Test drive, Quotes & booking, Email, Qualification, History**.
  6. **Assign / reassign a dealer:** (central only) pick a dealer in the Manage panel; if the lead's PIN isn't in that dealer's coverage you can tick "Also add PIN … to coverage", then click **Assign** (or **Reassign** with a reason). A dealer must then **Accept** or **Reject** the lead (the amber banner at the top is how the receiving dealer does that).
  7. **Schedule a test drive / follow-up:** open the **Test drive** or **Follow-ups** tab on the lead and add one there.
  8. **Mark as lost:** in Manage → Status pick **Lost**, then choose a reason (Price too high, Competitor selected, etc.) and confirm.
  9. **Convert to booking / customer:** click **Convert to customer** (top right of the lead) → go to Customers below. (A lead with a booking can't be deleted — mark it Lost instead.)
  10. **Spam / delete a lead:** the red trash icon on the lead, or **Delete lead** in the list row menu, both open a confirm dialog ("Use this for spam or invalid enquiries").
- **Things to check:**
  - **Validations:** on Capture Lead, Name, a valid 10-digit Mobile, Email and a 6-digit PIN are required; errors show inline.
  - **Empty state:** with no matches the list shows "No leads match. Capture a lead."
  - **Lifecycle:** after assigning, the lead shows "Awaiting dealer acceptance"; after the dealer accepts, status moves on; the History tab records every step.
  - **Notifications/read:** assigning, accepting/rejecting and converting each raise a toast; the receiving dealer gets an action item (see Overview → Needs attention).
  - **Permission scoping:** the **Unassigned** chip and dealer assignment controls are central-only; a sales manager adding a lead must pick one of **their** dealers; a dealer never sees other dealers' leads.

---

## Customers — `/crm/customers`

- **What it is:** Everyone in the CRM who has become a customer (converted from a lead or added directly). Each row opens a **Customer 360**.
- **Why it matters:** The customer record carries the booking, delivery and warranty, so its details must be complete.
- **Who can see it:** Everyone; scoped. Central/region can filter by dealership and see **Review duplicates**; dealers cannot.
- **Walkthrough:**
  1. Top-right **Add customer** opens `/crm/customers/new`; central also sees **Review duplicates**.
  2. The KPI cards (Total, Not booked yet, Booked, Bought, New this month, Details incomplete) are clickable filters.
  3. Filter with the search box and dropdowns: Stage, Source, Seeka & dealers (origin), Dealership (central only), Details (complete/incomplete), Consent, and "Added last 7/30/90 days". **Clear filters** resets them.
  4. Click a row to open the Customer 360; the row menu offers Customer 360, **Raise support ticket**, Copy mobile, Review duplicates.
- **Things to check:**
  - **Happy path:** filters persist in the URL, so opening a customer and pressing Back returns to the same filtered list.
  - **Empty states:** "No customers yet. Add one or open a lead and convert it." (or "No customers match these filters").
  - **Stage badges:** Not booked yet / Booked / Bought, plus an **Incomplete** badge when email, mobile or PIN is missing ("can't be booked yet").
  - **Permission scoping:** the **Review duplicates** button and the **Dealership** filter appear only for central/region (admin sees both); a dealer does not.

---

## Follow-ups — `/crm/follow-ups`

- **What it is:** The queue of scheduled follow-ups (calls, visits, messages) so no qualified lead is forgotten. Has a **List** and a **Calendar** view.
- **Why it matters:** Follow-ups keep warm leads moving toward a booking.
- **Who can see it:** Everyone; scoped. Central sees all; others can tick "My leads only".
- **Walkthrough:**
  1. Toggle **List / Calendar** (top left).
  2. Scope buttons: **Due today, Overdue, All pending, Done, All**; a period picker narrows by month; non-central users get "My leads only".
  3. **Create a follow-up:** top-right **New follow-up** opens `/crm/follow-ups/new` — pick the **Lead**, set **When**, choose a **Type** (Call / Visit / WhatsApp / Email / Other), click **Schedule**.
  4. On a row: **Add note** (saved on the lead's history) and, for pending ones, **Done** to complete it. Clicking the row opens the lead on its Follow-ups tab.
- **Things to check:**
  - **Happy path:** completing a follow-up removes it from "All pending" and moves it to "Done"; a note shows up on the lead's timeline/history.
  - **Validations:** Schedule requires both a lead and a date; Save note requires text.
  - **Empty states:** "Nothing here — you're on top of it." (or "No follow-ups in this period for this tab.")
  - **Permission scoping:** central sees every dealer's follow-ups; the "My leads only" checkbox only appears for non-central logins.

---

## Test Drives — `/crm/test-drives`

- **What it is:** All scheduled/completed test drives, with a small dashboard of counts on top.
- **Why it matters:** A test drive is a strong buying signal; this is the conversion step from interest to booking.
- **Who can see it:** Everyone; scoped.
- **Walkthrough:**
  1. The page header reads **Test Drive & Follow-Up**; a dashboard shows the period's numbers, then the list below.
  2. Filter the list by **status** (Requested, Scheduled, Confirmed, Completed, Cancelled, Rescheduled, No show).
  3. Test drives are **scheduled from a lead**: open a lead and use its **Test drive** tab (the list here is read-only and links back). Clicking a row opens the lead on the Test drive tab; the row menu offers "Open lead (complete / reschedule)" and "All test drives calendar".
- **Things to check:**
  - **Happy path:** scheduling on a lead's Test drive tab makes it appear here; completing/rescheduling is done back on the lead.
  - **Empty state:** "No test drives yet. Open a lead to schedule one." (the word "lead" is a link). The dashboard shows "No test drives in this period."
  - **Permission scoping:** central sees all dealers' drives; a dealer sees only its own.

---

## Bookings — `/crm/bookings`

- **What it is:** Every booking and its journey to delivery — KYC, payment & finance, insurance, registration, PDI and handover.
- **Why it matters:** A **booking** is the commercial intent to buy. It is tied to a **vehicle** (allocated on the booking) and driven through the pipeline to **delivery**, which is how a customer becomes "Bought".
- **Who can see it:** Everyone; scoped.
- **Walkthrough:**
  1. Top-right **New Booking** opens `/crm/bookings/new`.
  2. **Create a booking:** pick the **Customer** (customers are created from leads), type the **Model** and optional **Variant**, the **Booking price** (auto-filled from the price master if a platform price exists, otherwise typed), optional **Expected delivery** and **Notes**. Click **Create booking**.
  3. The KPI cards (Total, Confirmed, In progress, Ready for delivery, Delivered, **Balance pending**) sit above a clickable **Booking to delivery pipeline** and a **Buyer KYC** chart.
  4. Filter the list by **Balance** (Any / Balance pending) and **status** (Draft, Initiated, Pending payment, Confirmed, Under processing, On hold, Cancelled, Completed). Clicking a pipeline stage filters to bookings that reached it.
  5. Click a booking to open it (`/crm/bookings/[id]`). Header shows the booking, model and status with **Raise ticket** and **Edit** buttons (Edit only while the booking is open). Below is a **pipeline tracker**, **Vehicle allocation** (tie a vehicle/VIN to the booking), and the step sections: **Buyer KYC**, **Payment & finance** (record a payment via `/crm/bookings/[id]/payments/new`), **Insurance**, **Registration (RTO)** and **Handover checklist**. These move the booking toward delivery.
- **Things to check:**
  - **Happy path:** creating a booking lands on its detail page; recording a payment reduces the **Balance**; completing KYC/insurance/registration advances the pipeline.
  - **Validations:** New Booking needs a customer and a model; if a platform price exists the price field is locked to it (a manager can change it on the booking with a reason).
  - **Empty states:** "No bookings yet. Create one or book from a lead's quotation." and, when a stage/balance filter has no matches, a "Show all" reset.
  - **Vehicle/delivery link:** confirm a vehicle can be allocated on the detail page and that "Delivered" status is what marks the customer as "Bought".
  - **Permission scoping:** central sees all dealers' bookings; a dealer sees only its own.

---

## Support Tickets — `/crm/complaints`

- **What it is:** Every customer issue, query or request — before purchase, at booking and delivery, and after. Tickets carry an **SLA** (reply time and resolve time by priority).
- **Why it matters:** This is how after-sales and pre-sales problems are tracked and closed on time.
- **Who can see it:** Everyone; scoped. There is also a public **Customer support form** link (`/support`) for customers.
- **Walkthrough:**
  1. Top-right **Raise ticket** opens `/crm/complaints/new`; **Customer support form** opens the public form in a new tab.
  2. **Raise a ticket (3 steps):** Step 1 pick the **Customer** (search by name/mobile). Step 2 choose the **stage** it came up at — **Pre-sale, Booking, Delivery, Post-delivery, Service** (a "Suggested" badge hints the likely one), and link a booking/vehicle/service visit if relevant. Step 3 set **Type** (Complaint/Request/Query), **Category**, **Priority** (shows the reply/resolve SLA hours), **Raised via** channel, **Subject**, **Details**, optional photos, and optional owner. The sticky bar's **Raise ticket** is enabled once customer + stage + subject are filled.
  3. Back on the list, **stage tabs** (All tickets + one per stage with open counts) sit above filters: search, Status (incl. "Waiting (any)"), Priority, Type, and an **Overdue only** chip. KPI cards show Open, No reply yet, Past SLA, Waiting, Resolved, Rating.
  4. The row menu offers Open ticket, Customer 360, **Start working** (for Open/Reopened), and "Raise another for this customer".
  5. **Open a ticket** and work it from the **Next step** panel on the right: **Start working**, **Resolve** (enter how it was resolved), **Waiting on customer** / **Waiting on parts/OEM** (pauses the SLA), **Close ticket** (with a 1–5 star rating and feedback — only a dealer owner/manager can close), **Reopen**. Add updates and photos in the **Activity** timeline. The SLA card shows first-response and resolution due/overdue.
- **Things to check:**
  - **Happy path:** raising a ticket lands on its detail with status **Raised**; Start working → Resolve → Close walks the progress bar; "Waiting…" shows the SLA paused banner.
  - **Validations:** Resolve/Reopen/Waiting require a note; Close shows the rating control.
  - **Empty state:** "No tickets match."
  - **Notifications/read:** each action raises a toast; the customer is told the ticket number by message if they've given consent.
  - **Permission scoping:** central sees all (dealer column shows "Central" when there's no dealer); a dealer sees only its own; **Close** is limited to a dealer owner/manager.

---

## Lead Routing — `/crm/routing`  *(central-only)*

- **What it is:** A dashboard of how leads are auto-assigned to the nearest eligible dealer by PIN, model interest and capacity.
- **Why it matters:** It shows whether routing is working (how many auto vs manual vs unassigned, how fast dealers accept).
- **Who can see it:** **Central only.** A sales manager or dealer opening `/crm/routing` gets "Lead routing is managed by the Seeka central team and isn't available for your login."
- **Walkthrough:**
  1. Pick a period (Last 7/30/90/365 days) and optionally a region.
  2. KPI cards: Leads, Auto assigned, Manual assigned, **Unassigned** (links to `/crm/leads?unassigned=1`), Avg. assignment time.
  3. **Lead distribution by geography** (region chips + India map), **Routing criteria** (with an **Edit routing rules** button to Coverage for those who can configure), and **Dealer acceptance** (accepted / rejected / timed-out / avg time, top dealers).
  4. **Recent routing activity** lists each assignment; click a row to open the lead on its History/assignments tab.
- **Things to check:**
  - **Happy path:** changing period/region reloads the numbers; the Unassigned KPI and recent rows link correctly.
  - **Empty state:** "No routing activity yet." / "No assigned leads yet."
  - **Permission scoping:** confirm a non-central login gets the central-only note (admin sees the full dashboard).

---

## Salespeople — `/crm/salespeople`

- **What it is:** Seeka's own sales managers and every dealership's sales team. Open anyone for their full picture.
- **Why it matters:** Shows who owns which leads/targets across the network.
- **Who can see it:** Everyone; scoped. As central you get two tabs: **Seeka sales managers** and **Dealer sales executives**. A sales manager sees "My dealers & tasks" + dealer executives; a dealer owner sees only their own team.
- **Walkthrough:**
  1. As admin, switch between the **Seeka sales managers** tab (the network's managers) and the **Dealer sales executives** tab (every dealership's team).
  2. Click a person to open their detail (leads, targets, activity).
- **Things to check:**
  - **Happy path:** the tab choice stays in the URL (`?team=dealer`).
  - **Permission scoping:** the two-tab layout is central/region only; a dealer login goes straight to its own team list.

---

## Dealer Performance — `/crm/performance`

- **What it is:** Each dealer's leads, test drives, bookings and deliveries against their **monthly target**, plus who brought the sale in (Seeka vs the dealer's own).
- **Why it matters:** The scorecard used to set targets and compare dealers like-for-like.
- **Who can see it:** Central and sales managers (region). Scoped to the manager's dealers for a sales manager.
- **Walkthrough:**
  1. Pick a **period** with the period picker; targets can only be set for a **month** (a note reminds you if you pick a day/year).
  2. KPI strip: Leads, Converted, Test drives, Bookings, Deliveries, **Targets met**.
  3. **Who brought the sale in** compares Seeka-sourced vs dealer's-own conversion.
  4. **Dealer comparison** table: per dealer, assign a **Seeka sales manager** (if allowed), **Set target / Edit target** (Leads, Test drives, Bookings, Deliveries), and see actual-vs-target with a progress bar and status (Achieved / On track / Behind / Missed / No target).
- **Things to check:**
  - **Happy path:** saving a target updates the row's progress immediately; assigning a manager shows a toast.
  - **Validations:** Save target requires a dealer picked; target fields are numeric ≥ 0.
  - **Empty state:** "No dealers to show for this period"; "No Seeka sales managers yet" hint in the manager dropdown.
  - **Permission scoping:** the manager dropdown and target editing only appear when the login may assign/set them (admin can).

---

## Network Analytics — `/crm/analytics`

- **What it is:** How the whole dealer network is doing — funnel, dealer ranking, regions, cities and sources.
- **Why it matters:** The network-wide health view, with filters to slice by date, region, dealer, model and source.
- **Who can see it:** Central and sales managers (region, scoped).
- **Walkthrough:**
  1. Use the filter bar (date range, Region, Dealer, Model, Source; **Clear** resets).
  2. KPI cards: Leads, Sold, Bookings, Dealer reply time, Dealers on target, Tickets past SLA, Loans rejected, Delivery delays (several link to the relevant screen).
  3. **Network funnel**, **Last six months** bars, a **Dealer ranking** table (dealer names link to Dealer Analytics), and breakdowns **By region / By city / Lead sources**.
- **Things to check:**
  - **Happy path:** filters reload every chart; dealer links open `/crm/dealer-analytics?dealer=…`.
  - **Empty states:** "No dealers in this selection." etc.
  - **Permission scoping:** a sales manager sees only their dealers in every chart; a dealer login shouldn't reach this network view.

---

## Dealer Analytics — `/crm/dealer-analytics`

- **What it is:** Every dealership at a glance; open one for its funnel, targets, salespeople, bookings and tickets.
- **Why it matters:** Drill-down into a single dealer's performance.
- **Who can see it:** Central/region start on the **list of dealerships**; picking one opens its full analytics. A dealer login goes straight to its own.
- **Walkthrough:**
  1. As admin you first see the dealer **list**; click a dealership (or arrive via a link with `?dealer=`) to open its analytics.
  2. Use **All dealerships** (top-left back link) to return to the list.
- **Things to check:**
  - **Happy path:** the `?dealer=` address both drives the detail and lets you go back to the list.
  - **Permission scoping:** the list + back link only appear for central/region; a dealer sees only its own dealership and no picker.

---

## Network Coverage — `/crm/coverage`  *(central-only)*

- **What it is:** Regions, territories and the PIN-code → dealer mapping — the base that lead routing uses.
- **Why it matters:** If a PIN isn't mapped to a dealer, leads from that PIN land in the unassigned queue.
- **Who can see it:** **Central only.** Others get "Network coverage is managed by the Seeka central team…".
- **Walkthrough:**
  1. **Regions:** enter Code, Name, optional Manager, click **+** to add; trash icon removes.
  2. **Territories:** Code, Name, optional Region, add/remove the same way.
  3. **PIN-code → dealer coverage:** enter a PIN, pick a Dealer, optional Territory, tick **Primary**, click **Map**. Existing rows can be made **Make primary** or removed. **Bulk import** accepts `PIN,dealer code,primary` lines (e.g. `411001,DLR-PUNE-01,yes`).
- **Things to check:**
  - **Happy path:** adding a region/territory/PIN updates its list and toasts; bulk import reports "X added · Y skipped".
  - **Validations:** Add buttons are disabled until required fields are filled.
  - **Empty states:** "No regions yet", "No PIN mappings yet — map PINs to dealers to enable lead routing."
  - **Permission scoping:** confirm a non-central login gets the central-only note.

---

## CRM Settings — `/crm/settings`  *(central-only, with a small dealer-admin subset)*

- **What it is:** Team logins, outgoing email, prices, customer messages, lead sources/assignment/routing and the website API.
- **Why it matters:** Controls prices used on quotations/bookings, who can log in, and how leads are captured.
- **Who can see it:** **Central** sees every tab. A **dealer owner/manager** sees only **Team & logins**, **Lead sources**, **Lead assignment** and **Email**; everyone else gets "CRM settings are managed by the Seeka central team and your dealer owner."
- **Walkthrough:**
  1. Tabs: **Team & logins, Lead sources, Lead assignment, Email (SMTP)**, and (central only) **Lead routing, Price master, Customer messages**.
  2. **Price master:** add a Model, optional Variant, **Ex-showroom ₹** and **Max discount ₹**, click **Save price**. Quotations take the ex-showroom price from here (salespeople can't type a price); a discount above the limit needs manager/central approval. The trash icon **retires** a price.
- **Things to check:**
  - **Happy path:** saving a model+variant that already exists updates it; retiring marks it "Retired" (dimmed).
  - **Validations:** Save price needs a model and a price > 0.
  - **Empty state:** "No prices yet — add each model the network sells."
  - **Permission scoping:** confirm a dealer-admin sees only the four allowed tabs, and a plain dealer/sales login gets the "managed by…" note (admin sees all tabs).


<div style="page-break-after: always;"></div>

---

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


<div style="page-break-after: always;"></div>

---

# Service & Workshop

> These four screens are fully built but **parked** — the "Service & Workshop" group is hidden from the left sidebar for now, so you will probably **not** see it in the menu. You can still open every page by typing its web address (URL) in the browser's address bar, e.g. add `/dms/job-cards` after the site name. Log in as **admin** first so you have full access.

---

## Appointments — `/dms/service-appointments`

**What it is:** A booking diary for workshop visits. Each appointment records which vehicle is coming in, when, what the complaint is, and (optionally) which technician and service bay will handle it.

**Why it matters:** This is the front door to the workshop. An appointment is later turned into a Job Card (the actual repair order) with one click, so it is the starting point of the whole service flow.

**Who can see it:** Admin and any staff with DMS (dealer-management) access. An admin can do everything. The page is read-only for users without write permission.

**Walkthrough:**
1. Go to `/dms/service-appointments`. You see a stats row (Booked / Converted / Cancelled / HV) and a table of appointments.
2. Click **New Appointment** (top right).
3. Pick a **Vehicle** (search by VIN or model), optionally type a **Customer** name, and set the **Requested date & time**.
4. Tick **High-voltage work** if the job touches the battery or motor. When you tick it, the Technician and Service Bay lists shrink to only HV-certified technicians and HV bays, and any non-HV choice you already made is cleared.
5. Optionally choose a **Technician** and **Service Bay** (both default to "— Unassigned —"), and fill in **Complaint / Reason** and **Remarks**.
6. Click **Book appointment**. You land on the appointment's detail page with a **Booked** badge.
7. On the detail page, while status is **Booked**, you can **Assign** (technician + bay), **Edit**, **Cancel**, or click **Start work**.
8. Click **Start work** — the appointment becomes **Converted** and you are taken straight to a new **Job Card** for that vehicle.

**Things to check:**
- A booked appointment with no technician or bay shows an amber "No technician / service bay assigned yet" notice with an **Assign** button.
- Ticking **High-voltage work** really does filter out non-HV technicians and bays.
- **Start work** creates a job card and the appointment's status flips to **Converted**; the detail page then shows a link to the created **Job card**.
- A Converted or Cancelled appointment can only be **Deleted** (the Start/Assign/Edit buttons disappear).

---

## Job Cards — `/dms/job-cards`

**What it is:** The workshop repair order. A job card lists the **parts** consumed and the **labour** performed against one vehicle, and it is what issues stock and posts the bill.

**Why it matters:** This is where real money and real stock move. When a job is completed, the parts are **issued (consumed) from the chosen warehouse** and the revenue is posted. Because it drains stock, the parts quantity is **capped at what is actually available** so you can never issue more than exists.

**Who can see it:** Admin and DMS staff. Write actions (create, complete, cancel) require write permission.

**Walkthrough — creating a job card:**
1. Go to `/dms/job-cards`. You see analytics plus a table of all job cards.
2. Click **New Job Card**.
3. In the **Job** card: pick a **Vehicle**; choose the **Parts Warehouse** (this is the warehouse the parts will be taken from — leave it on "— None —" only for a labour-only job); optionally set **Technician**, **Service Bay**, **Odometer (km)** and **Service Date**; tick **High-voltage (battery / motor) work** if relevant; type the **Complaint / Notes**.
4. In the **Parts** section, click **Add part** (or scan a barcode into the "Scan part barcode…" box). For each line, pick the **Part**, then enter **Qty** and **Rate**. The line **Amount** and the running **Parts / Labour / Total** at the bottom update live.
5. In the **Labour** section, click **Add labour** and fill in **Work**, **Hours** and **Rate**.
6. Optionally add **Photos**.
7. Finish with either **Save as estimate** (creates the card in **Estimate** status) or **Create job card** (creates it as a live **Open** job). You can also **Cancel** to back out.

**Walkthrough — the green stock hint and the quantity cap (please test this):**
1. On a new or edited job card, first choose a **Parts Warehouse** at the top.
2. Add a part line and select a part. Directly under the part picker a small coloured hint appears:
   - **Green** — e.g. "12 available — use up to 12" when that part is in stock in the chosen warehouse.
   - **Red/rose** — "0 available — nothing to issue" when there is none.
   - No hint shows until both a warehouse **and** a part are chosen.
3. Now try to over-order: type a **Qty** larger than the green number. The input **hard-caps** the value back down to the available amount, the box turns **amber**, and a tiny amber **"max N"** note appears (N = the available quantity).
4. Confirm you simply cannot save a quantity above what is in stock.

**Walkthrough — running a job through its lifecycle:**
1. Open a job card. The status badge shows one of: **Estimate**, **Open**, **Completed**, **Cancelled**. A "Job progress" card shows the steps **Opened → Quality check → Completed**.
2. If it is an **Estimate**, click **Approve estimate** — it becomes **Open**.
3. While **Open**, click **Record QC** to sign off the quality check: enter **Checked by** (required) and an optional **Note**, then **Record QC**. The Quality-check card turns green with "Signed off".
4. Click **Complete**. The job becomes **Completed** — this is the point where parts are issued from stock and the revenue is posted. The activity timeline shows "Completed — parts issued & billed".
5. On a **Completed** job, **Cancel Job** reverses both the issued parts (stock ledger) and the posted revenue (GL).
6. On an Estimate/Open job you can also **Assign**, **Edit**, **Delete**, and raise a **Warranty claim** (top-right button — takes you to a new claim pre-filled from this job).

**Things to check:**
- The green/red hint and the amber "max N" cap behave exactly as above. This is the headline change to test.
- A labour-only job (no parts, no warehouse) can be created and completed.
- **Approve estimate** only appears on an Estimate; **Record QC** and **Complete** only on an Open job; **Cancel Job** only on a Completed job.
- Completing a job with parts should reduce the stock of those parts in the chosen warehouse.

---

## Technicians — `/dms/technicians`

**What it is:** The list of workshop technicians (mechanics/engineers) who can be assigned to appointments and job cards.

**Why it matters:** HV (high-voltage) jobs may only go to HV-certified technicians, so this list drives who can take battery/motor work.

**Who can see it:** Admin and DMS staff.

**Walkthrough:**
1. Go to `/dms/technicians` and click **New Technician**.
2. Enter **Name** (required), **Phone**, and **Skills** (free text, e.g. "Battery diagnostics, brakes, suspension").
3. Tick **HV certified** if they are cleared for high-voltage work, and tick **Active** to keep them selectable.
4. Click **Create technician**.

**Things to check:**
- An **HV certified** technician appears with a "· HV" tag in the technician pickers on appointments and job cards.
- An HV appointment/job only offers HV-certified technicians.
- Editing lets you change all fields; toggling **Active** off should remove them from future selections.

---

## Service Bays — `/dms/service-bays`

**What it is:** The physical workshop bays (work stations) a vehicle can be parked in for service.

**Why it matters:** Like technicians, HV work needs an HV-equipped bay, so this controls where high-voltage jobs can be booked.

**Who can see it:** Admin and DMS staff.

**Walkthrough:**
1. Go to `/dms/service-bays` and click **New Bay**.
2. Enter the **Name** (e.g. "Bay 1").
3. Tick **HV bay** if it is equipped for high-voltage work, and **Active** to keep it selectable.
4. Click **Create bay**.

**Things to check:**
- An **HV bay** shows a "· HV" tag in the bay pickers.
- An HV appointment/job only offers HV bays.
- Deactivating a bay removes it from future selections.

---

# Warranty Management

> This group **is** visible in the sidebar (as admin). It covers the full warranty lifecycle: the coverage templates (Plans), the certificates issued per vehicle (Warranties), the automated eligibility engine, the claims raised against coverage, the diagnostic fault-code catalogue, and the reporting dashboard.

---

## Reports — `/dms/warranties/analytics`

**What it is:** The "Warranty Analytics (EV)" dashboard — charts and totals for claims, costs, rejection/approval rates, claims by model/component/dealer, top fault codes, battery-health risk and a forward cost forecast.

**Why it matters:** It is the management view of how warranty is performing. Nothing is edited here — it is read-only insight built from the real warranty and claim data.

**Who can see it:** Admin and DMS staff with aftersales access.

**Walkthrough:**
1. Go to `/dms/warranties/analytics`.
2. Read across the cards and charts — total claims, total cost, open claims, approval/rejection rate, claims-by-month, battery SoH buckets, etc.

**Things to check:**
- The page loads without errors even on a fresh database (numbers may be zero).
- Figures move in step with what you do elsewhere (e.g. after you submit or settle a claim, the open/settled counts change).

---

## Warranties — `/dms/warranties`

**What it is:** The list of **warranty certificates** — one per vehicle, issued at sale/delivery. A certificate bundles together the individual component coverages (vehicle, battery, motor, etc.).

**Why it matters:** This is the record of what each customer's car is covered for. A claim can only exist against coverage that lives here, and the eligibility engine reads these dates and limits.

**Who can see it:** Admin and DMS staff.

**Walkthrough:**
1. Go to `/dms/warranties`. You see stat cards (Active certificates, Expiring soon, Total certificates, Registered this month) and a table with columns **Certificate / Vehicle / Customer / Plan / Coverages / Delivered / Status**.
2. Click a certificate number to open its registration detail (component coverages, timeline, claims).
3. To issue one by hand, click **Register Warranty** (top right) → you land on `/dms/warranties/register`, where you pick a vehicle and apply a **Plan** to generate its coverages and a certificate.

**How a plan attaches to a vehicle (important):**
- A warranty is created either **automatically at delivery** (see the toggle on the Plans page) or **manually** via **Register Warranty**.
- Registering applies a **Plan** to a delivered vehicle: each coverage line in the plan (component + months + km + SoH + claimable %) becomes a live coverage on that vehicle, with start and expiry dates.
- You can also add a single standalone coverage directly: open `/dms/warranties/new` to create one warranty record (choose Vehicle, Component, Start date, Coverage months, optional Km limit and Battery SoH threshold, Status Active/Void).

**Things to check:**
- A registered certificate shows the right number of coverages and a plan name.
- A warranty that already has claims **cannot be deleted** — you must **Void** it instead (its status shows "Void").
- "Expiring soon" counts certificates where a coverage ends within ~30 days.

---

## Warranty Plans — `/dms/warranties/plans`

**What it is:** Reusable **coverage templates**. Each plan holds one or more component-coverage lines; you set the terms once and apply the plan at registration.

**Why it matters:** Plans are how consistent coverage gets issued across the fleet, and they power the auto-register-at-delivery behaviour. They are also the link in the chain that lets a vehicle be dispatched/delivered with warranty attached.

**Who can see it:** Admin and DMS staff.

**Walkthrough:**
1. Go to `/dms/warranties/plans`. You see the **"Auto-register warranty at delivery"** toggle and a grid of plan cards.
2. The auto-register toggle (top):
   - **On / Automatic** (default) — delivering a vehicle issues its warranty automatically, from the attached plan, or default coverage if none.
   - **Off / Manual** — staff register every warranty by hand after delivery.
   Flip it and confirm the toast message ("Auto-registration ON" / "…OFF — register manually").
3. Click **New Plan**.
4. Fill in the **Plan** card: **Code** (e.g. "WP-STD"), **Name** (e.g. "Standard EV Warranty"), tick **Active**, optional **Description**.
5. In **Component coverage**, click **Add coverage** for each line. Per line set **Component**, **Months**, **Km limit**, **SoH %**, **Claimable %**, and tick **Transfers** if the coverage carries to a new owner.
6. Click **Create plan**.

**How a plan attaches to a vehicle, and why dispatch needs one:**
- A plan is just a template until it is **applied** to a vehicle. That happens at **Register Warranty** (or automatically at delivery when the toggle is On). Applying it turns each coverage line into a live coverage on that vehicle and prints a certificate.
- Because delivery/dispatch is expected to issue a warranty, a vehicle should have a warranty plan available (attached, or the default) so coverage can be generated at hand-off. If auto-register is On and no plan/coverage is available, no certificate can be produced at delivery — so confirm a plan exists before dispatching.

**Things to check:**
- A plan must keep at least one coverage line (the delete button on the last line is disabled).
- Turning auto-register **Off** then delivering a vehicle should leave its warranty to be created by hand.
- An inactive plan should not be offered for new registrations.

---

## Eligibility Check — `/dms/warranties/eligibility`

**What it is:** An **automated eligibility engine** for a single vehicle. It validates coverage status, mileage against any km limit, battery health against any SoH threshold, fault-code match and service history, and gives an overall **Eligible / Review / Not Eligible** verdict.

**Why it matters:** It tells you, before anyone raises a claim, whether a vehicle's problem is actually covered — removing guesswork and giving a printable record.

**Who can see it:** Admin and DMS staff.

**Walkthrough:**
1. Go to `/dms/warranties/eligibility`. With no vehicle chosen yet, you get a vehicle picker ("Pick a vehicle to validate its warranty eligibility…").
2. Pick a vehicle and run the check. The report opens showing:
   - A vehicle banner (model, VIN, customer, job card, odometer, dealer).
   - Six stat cards: **Overall Eligibility**, **Warranty Status**, **Coverage Type**, **Total Check Points** (with passed/failed), **Checked On**, **Checked By**.
   - An **Eligibility Check Results** table where each check point shows **Passed** (green), **Review** (amber) or **Failed** (red).
   - A summary ring, optional **Fault Code Validation**, **Recent Checks**, and coverage/maintenance panels.
3. Use **Download PDF** to print the report, **New Eligibility Check** to run another, and **View warranty registration** (if that vehicle has one) to jump to its certificate.

**Things to check:**
- Picking a vehicle with no active coverage keeps you on the picker (it will not invent a random car).
- The overall verdict matches the individual checks (all passed → Eligible; any fail → Not Eligible; warnings → Review).
- The battery-SoH and km-limit checks reflect the vehicle's real figures against the coverage's thresholds.

---

## Warranty Claims — `/dms/warranty-claims`

**What it is:** The claims a dealer/workshop raises against a vehicle's warranty coverage, each tracked through a status lifecycle and optionally tied to a job card.

**Why it matters:** This is the money-recovery side of warranty: a claim captures the fault, the amount, the eligibility result, and moves through submit → approve → settle. It is also where a **free replacement part gets sent to the dealer** (see the lifecycle note below).

**Who can see it:** Admin and DMS staff with aftersales access.

**Walkthrough — creating a claim:**
1. Go to `/dms/warranty-claims`. You see claim analytics and a table.
2. Click **New Claim** (or use **Check eligibility** to run the engine first). You can also start a claim pre-filled from a job card via the **Warranty claim** button on a job-card detail page.
3. Choose the **Warranty** (the coverage this claim is against) and, optionally, the **Job card**. Fill in the fault details (claim type, category, fault code, diagnosis, parts needed, failure date/odometer/location), attach evidence/documents, and set the **Claim amount**.
4. Save. The claim opens in **Draft**.

**The claim lifecycle — submit → approve → settle (please test each hop):**
1. **Draft** — newly created. Actions on the detail page: **Edit**, **Delete**, **Submit Claim**, **Cancel Claim**. The **Eligibility** panel shows the automated verdict.
2. Click **Submit Claim** → status becomes **Submitted** (in the OEM pipeline).
3. On a **Submitted** claim, actions are **Reject** or **Approve**.
   - **Approve** → status **Approved** (an approved amount is recorded; "outstanding" = approved − reimbursed).
   - **Reject** → status **Rejected** (final).
4. On an **Approved** claim, click **Mark Settled** → status **Settled** (the claim is closed out / reimbursed).
5. A Draft or Submitted claim can also be **Cancelled** (withdrawn).

**How issuing a warranty part routes THROUGH THE DEALER (important):**
- When a warranty repair needs a **free replacement part**, that part is not simply handed out — it is dispatched to the dealer who is handling the claim, and recorded against the claim.
- This happens on the **stock allocation / trade** screen at `/dms/warranties` → not here but under Stock: open **New Allocation** at `/stock/allocation/new`.
- On that form choose the purpose tile **"Warranty issue"** — described in-app as: *"Send a free replacement part to the dealer handling a warranty claim — approved, dispatched, then the dealer confirms receipt."*
- You then pick the **Dealer / distributor** (stock moves into that party's warehouse), optionally link the **Warranty claim** (so "the issued parts get recorded on this claim for warranty tracking"), and add the part lines.
- This is **raised for approval** (it is not free-for-all): the approver must approve it on the **Requests** tab before stock actually moves, then it is fulfilled/dispatched, and finally the dealer confirms receipt. The part line quantities here are **capped at available stock** exactly like job cards (green "in stock — you can issue up to N" hint plus the amber "max N" cap).

**Things to check:**
- The action buttons change correctly at each status (Submit on Draft; Approve/Reject on Submitted; Mark Settled on Approved).
- The Eligibility panel on the claim matches what the standalone Eligibility Check would show for that vehicle.
- A claim created from a job card carries over the fault code, diagnosis and amount.
- When you raise a **Warranty issue** trade and link this claim, the dealer/distributor you choose is the one the stock is sent to, and it requires approval before moving.

---

## Fault Codes — `/dms/warranties/fault-codes`

**What it is:** The catalogue of diagnostic fault codes (the EV's trouble codes) and which component each maps to.

**Why it matters:** The eligibility engine matches a claim's fault code against this catalogue to confirm the fault belongs to a covered component. Claims reference these codes.

**Who can see it:** Admin and DMS staff.

**Walkthrough:**
1. Go to `/dms/warranties/fault-codes`. You see the code catalogue table. A small sub-nav strip at the top (Overview / Eligibility / Fault Codes) lets you hop between the warranty setup/reference pages.
2. Click **New Fault Code**.
3. Fill in the code's details (code, description, the component it maps to) and save.

**Things to check:**
- A fault code you add here becomes selectable/matchable on a claim and in the Eligibility Check's "Fault Code Validation" panel.
- The code's mapped component lines up with the coverage component on eligibility (a match shows a green "Match" badge; a mismatch shows amber "Review").


<div style="page-break-after: always;"></div>

---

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


<div style="page-break-after: always;"></div>

---

# Settings (Admin)

The **Settings** group is where an admin sets up *who* can sign in and *what* each person is allowed to see and do. You create **Users**, organise them into **Departments**, and control the rules in **Role Access**. Together these three screens drive every other menu in the app: the department you put a person in decides their role, that role's row in the Role Access matrix decides which modules and features they see and whether they can approve documents, and approval chains (Management always; the Director signs off; Finance is additionally needed above a value limit) flow from the same matrix.

> **Heads up — admin only.** The whole Settings group appears in the sidebar *only* when you are signed in as a **Super Admin**. Other users (Production, Store, Sales, Finance, CRM, Director, Dealer, etc.) never see it at all. So test these screens logged in as admin.

---

## How Department → Role → Role-Access → Sidebar all connect

Read this once before testing — it explains why two people can log in and see completely different menus.

1. **Department sets the role.** Every *staff* (internal) user must belong to one **Department**. Each department has an **Access level** (for example "Production", "Store / Inventory", "Sales", "Finance", "CRM", "Oversight", "Management"). When you put a user in a department, they automatically get that department's access level as their **role** — there is no separate "pick a role" box. Change a user's department and you change their role.
2. **Role decides what the matrix looks up.** The user's role is a row in the **Role Access** matrix on `/settings/roles`.
3. **The matrix decides the menu and the buttons.** For each module (Stock, Manufacturing, Buying, Selling, Finance, Dealership, CRM) the matrix says whether that role can **View** (module shows in the sidebar), **Edit** (create/cancel), and **Approve** (sign off submitted documents). Indented **feature** rows turn finer parts of a module on or off (e.g. show Stock but hide the ledger).
4. **So the sidebar is personal.** A Production person sees Manufacturing + a slice of Stock; a Finance person sees the money modules and can approve; a Director sees everything read-only. That is all coming from this matrix plus their department's access level.
5. **Approvals (maker-checker).** Some documents must be *submitted* by one person and *approved* by another. Who can approve is driven by the **Approve** column in the matrix. By default Management (Super Admin) and the Director can approve everywhere, and Finance can approve the money-adjacent modules; above a Purchase Order value limit, Finance is additionally required.

A quick way to test the whole chain: create a department, create a user in it, sign in as that user (or check their sidebar), then go back and toggle something in the matrix and confirm the user's menu/buttons change on their next sign-in.

---

## Users — `/settings/users`

**What it is.** The list of everyone who can sign in, plus a form to create or edit a user. Reached from the sidebar under **Settings › Users**, or directly at `/settings/users`.

**Why it matters.** This is the only place to invite a new person, reset a password, disable an account, or move someone to a different department (which changes what they can do). Dealer/distributor logins also start here.

**Who can see it.** Super Admin only.

### Walkthrough — create a staff user

1. On `/settings/users`, click **New User** (top-right, with a **+**). You land on **New User** (`/settings/users/new`).
2. Under the **Account** card, fill in **Name** (e.g. *Jane Doe*) and **Email** (e.g. *jane@company.com*).
3. **Password** — you can leave it blank to auto-generate a strong temporary password, type one, or click **Generate** (the eye button shows/hides it). The password is shown **once** after saving.
4. **Account type** — pick **Staff** (the tile that says "Internal team member — access comes from their department"). The other tile is **Dealer portal** (external).
5. A **Department** dropdown appears, grouped by access level (Management and Oversight at top, then the operational teams). Pick the team — the helper text tells you which access level that team grants. If there are no departments yet, it says "No departments yet — create one first" and offers a **Create a department** link.
6. **Position** — choose **Member**, **Manager**, or **Coordinator**. Manager leads the whole team; Coordinator is the second-in-charge who runs its store/resources.
7. If the chosen department is a **CRM** team, an extra **CRM tier** box appears (CRM Manager (central) / CRM Support / Regional Manager). For a Regional Manager a note explains the central team assigns which dealers they cover.
8. The **Disabled (cannot sign in)** checkbox can be left unticked for a normal new user.
9. Click **Create user**. If a temporary password was generated, a dialog pops up titled "User created — copy the password now" with the **Email**, the password, and a **Copy** button. Copy it and hand it over — it is shown only once. Click **Done** to return to the list.

### Walkthrough — create a dealer / distributor login

1. Click **New User**, fill **Name** and **Email**, then under **Account type** pick **Dealer portal**.
2. A bordered panel appears. By default it is **New dealer / distributor**; the link on the right switches to **Add a login to an existing one** (and back with "Create a new one instead").
3. **New** path: choose **Type** — *Dealer* (sells to end customers) or *Distributor* (supplies a network of dealers). For a Dealer you can also pick **Belongs to distributor** (or "Independent — no distributor"). Enter a **Dealer code** / **Distributor code**. The **Name** above becomes the business name; address/GSTIN/routing are set later on its page.
4. **Existing** path: just pick the **Dealership** from the dropdown.
5. Click **Create user** and copy the one-time password as above.

### Walkthrough — edit / reset password / disable

1. On the list, click a person's **name** to open their **Edit** page. (A *dealer* login opens its dealership page in DMS instead.)
2. Change fields as needed. To reset a password, type or **Generate** a new one (blank keeps the current one) — it is shown once on save.
3. Tick **Disabled (cannot sign in)** to suspend an account without deleting it.
4. Click **Save changes**. On a password reset you'll see the "Password reset — copy it now" dialog.

### Things to check

- **Happy path:** New User appears in the list with an **Active** status badge and the correct **Role** badge + department name underneath.
- **One-time password:** the generated password dialog shows, **Copy** works (toast "Password copied"), and the password is *not* shown again anywhere.
- **Validations:** empty Name/Email are rejected; a bad email is rejected ("Enter a valid email"); a typed password shorter than 6 characters is rejected. For a Staff user with no department picked: "Pick a department — it sets their access". For a dealer login with no dealership selected / no code entered: the matching error shows.
- **Department drives role:** create two users in two different departments and confirm their **Role** badge differs and matches each department's access level. Move a user to a different department, save, and confirm the role badge changes.
- **Disabled works:** disable a user, confirm the **Disabled** badge, and confirm that account can't sign in.
- **Search:** the **Search users…** box filters the list (type a name/email).
- **Empty state:** with no matching users the table reads **"No users found."**
- **Dealer rows:** a dealership with no portal login yet shows **"No login"** in amber in the Email column; its name links to the DMS dealer page.

---

## Departments — `/settings/departments`

**What it is.** The teams people belong to — each has an **Access level** and (optionally) a **Manager**, **Coordinator**, and a **store**. Shown as cards grouped by access level. Reached from **Settings › Departments** or `/settings/departments`.

**Why it matters.** A department's **Access level** *is* the role every member of that team gets — so this is where you decide the access that the Users screen hands out. Production teams get their own store automatically and their members are scoped to that store.

**Who can see it.** Super Admin only.

### Walkthrough — create a department

1. On `/settings/departments`, click **New Department** (top-right, **+**). You land on **New Department** (`/settings/departments/new`).
2. Optionally add a **Team photo** (drag/drop or choose a file) — it appears on the card and detail page.
3. Enter a **Name** (e.g. *Assembly Line*).
4. Pick an **Access level** from the dropdown. Each option shows a label and a hint:
   - **Management** — Full access + user management
   - **Oversight** — Read-only across all modules
   - **Production** — Manufacturing & BoMs
   - **Store / Inventory** — Stock, receipts, damage
   - **R&D** — Product design + purchasing
   - **Sales** — Sales orders, customers & delivery
   - **Finance** — Invoices, payments, ledgers
   - **CRM** — Leads, follow-ups, test drives, customers
   Helper text: "Everyone on this team gets this access automatically."
5. If you pick **Production**, a note appears explaining the team automatically gets its own store, which it builds from and whose stock its members see.
6. Leave **Disabled** unticked for a live team.
7. Note the reminder: you don't add people here — you add them from **Settings › Users**, where each person picks this team and their position (manager/coordinator).
8. Click **Create department**. You return to the grouped card list.

### Walkthrough — view / edit / delete a department

1. On the list, click a department **card** to open its detail page (`/settings/departments/<id>`). It shows a banner, the **Access level**, **Manager**, **Coordinator**, **Store**, and the **Team** roster (members, with Manager/Coordinator badges).
2. Click **Edit** to change the name, photo, access level, or disabled state. Click **Delete** to remove it — a confirm dialog explains members keep their accounts but lose the department link, and it can't be undone.

### Things to check

- **Happy path:** the new department appears as a card under the correct access-level section; the card shows the access-level badge, the manager (or "No manager yet"), the member count, and the store (or "No store linked").
- **Validation:** an empty **Name** is rejected ("Name is required").
- **Production → store:** create a Production department and confirm the "gets its own store" note, then confirm (on the detail page) a store is linked once members are added.
- **Drives access end-to-end:** create a department at, say, **Finance**, then create a user in it (Users screen) and confirm that user's role is Finance and their sidebar shows the finance modules.
- **Grouping:** departments are grouped by access level, leadership (Management, Oversight) first; confirm a new one lands in the right section.
- **Empty state:** with none created the page reads "No departments yet. Create one to group a team under a manager."
- **Delete safety:** delete a department that has members and confirm the members still exist in Users (just without that department).

---

## Role Access — `/settings/roles`

**What it is.** The editable grid that controls, for every role, which modules it can **View**, **Edit**, and **Approve**, plus finer **feature** toggles within a module. Reached from **Settings › Role Access** or `/settings/roles`.

**Why it matters.** This is the master switchboard for the whole app's permissions. Turning **View** off for a role hides that module from everyone on that role; turning **Approve** on lets that role sign off documents (maker-checker). Management (Super Admin) always has full access and isn't editable.

**Who can see it.** Super Admin only.

### Layout

- Two tabs at the top: **Staff** and **Dealer / Distributor**.
- On **Staff**: a short legend (View = shows the module, Edit = create/cancel, Approve = sign off submitted documents), a **Save changes** button, then a **Who can approve** card that lists, per module, the access levels that can approve right now (it updates live as you tick Approve boxes, before you even save). Below that is one card per editable role (Director, Production, Store / Inventory, R&D, Sales, Finance / Accounts, CRM), each with a table of modules.
- Each module row has three checkboxes: **View**, **Edit**, **Approve**. Indented grey rows beneath a module are its **features** (e.g. under Stock: Items & Warehouses, Distribution, Stock Operations, Control & Reports) with a single **View** checkbox that only works when the parent module's View is on.
- The **Dealer / Distributor** tab is read-only — dealer logins only ever see their own portal; nothing is editable there.

### Walkthrough — change what a role can see and do

1. Open `/settings/roles` and stay on the **Staff** tab.
2. Find the role card you want (e.g. **Production**).
3. **Toggle View** on a module (e.g. tick **Selling › View**) to make that module appear in that role's sidebar; untick to hide it. (Unticking View also clears Edit and Approve for that module — you can't act on something you can't see.)
4. **Toggle Edit** to let the role create/cancel in that module. Ticking Edit automatically turns View on too.
5. **Toggle Approve** to let the role sign off submitted documents in that module (maker-checker). Ticking Approve also turns View on. Watch the **Who can approve** card at the top update immediately to include this role for that module.
6. **Toggle a feature** (an indented row) to show/hide just part of a module — e.g. under **Stock**, untick **Control & Reports** to hide the ledger while keeping the rest of Stock. (Feature checkboxes are disabled until the module's View is on.)
7. Click **Save changes** (top-right; it's enabled only after you've changed something). A toast confirms: "Role access saved — applies on each user's next sign-in."

### Things to check

- **Happy path:** tick some boxes, **Save changes** enables, save succeeds with the toast, and the page reloads the saved state.
- **Implied nav:** ticking **Edit** or **Approve** auto-ticks **View**; unticking **View** wipes that row's Edit and Approve. Confirm both behaviours.
- **Feature gating:** a feature checkbox is greyed out until its module's **View** is ticked; once View is on it becomes clickable.
- **The matrix really changes things (the key test):**
  - Turn a module's **View** *off* for a role, save, then sign in as a user with that role (or check their sidebar) and confirm that module's menu is gone. Turn it back on and confirm it returns. Changes apply on the user's **next sign-in**.
  - Turn **Edit** *off* for a role in a module and confirm that user can no longer create/cancel there (buttons hidden/disabled).
- **Approve gates behave:** give a role **Approve** on a module, confirm it now appears in the **Who can approve** card, then confirm a user with that role can approve a submitted document in that module. Remove it and confirm they can't. Keep in mind the built-in rules still apply: Management and Director approve broadly, and a Purchase Order above the value limit additionally needs Finance.
- **Management is fixed:** there is no editable card for Super Admin — confirm it's absent and that admins always have everything.
- **Dealer tab is read-only:** switch to **Dealer / Distributor** and confirm every checkbox is disabled, only the **Dealer Portal** row is ticked for View, and the note explains access is fixed.
- **Unsaved guard:** with no changes, **Save changes** is disabled; after a change it enables.
- **Empty/loading state:** on a slow load the page briefly shows a skeleton placeholder before the cards appear.
