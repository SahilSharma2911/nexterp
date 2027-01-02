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
