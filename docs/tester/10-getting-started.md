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
