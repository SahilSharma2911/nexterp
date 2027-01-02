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
