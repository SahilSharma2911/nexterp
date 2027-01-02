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
