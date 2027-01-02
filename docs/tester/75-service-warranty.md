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
