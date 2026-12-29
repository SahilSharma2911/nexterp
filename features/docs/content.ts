// Documentation content. Plain data so pages stay simple and static.

export type DocSection = {
  heading: string;
  body?: string[];
  list?: string[];
};

export type Doc = {
  slug: string;
  title: string;
  area: string;
  open?: string; // link to the live module
  summary: string;
  sections: DocSection[];
};

export const AREAS = [
  "Stock",
  "Manufacturing",
  "Buying",
  "Selling",
  "Accounts",
  "Dealership",
  "Platform",
] as const;

export const DOCS: Doc[] = [
  // ---------------- Stock ----------------
  {
    slug: "items",
    title: "Items",
    area: "Stock",
    open: "/stock/items",
    summary: "Your products and materials — the “what” everything else refers to.",
    sections: [
      {
        heading: "What it is",
        body: [
          "An Item is anything you buy, sell, store, or build — a finished product, a raw material, or even a service.",
          "Every other document (orders, receipts, invoices, BOMs) points at Items, so this is usually the first thing you set up.",
        ],
      },
      {
        heading: "Key fields",
        list: [
          "Item Code (SKU) — the unique id. Leave blank and the system auto-generates one like ITEM-00042.",
          "Unit of Measure (UOM) — how it's counted/sold (Nos, Kg, Litre, Box…).",
          "Valuation Rate — cost per unit. Standard Selling Rate — default sale price.",
          "Image — an optional product photo, shown in lists and on the item.",
          "Maintain stock — track it in inventory (uncheck for services).",
          "Traceability — None, Batch or Serial; either way every unit gets its own barcode on receipt (see “Barcodes & Traceability”).",
          "Specifications — free key/value facts (Material, Weight…).",
          "Variants — mark an item a “template” and generate child items from attributes (Size: S/M/L × Colour).",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Stock levels are tracked per Item per Warehouse. Items appear on Stock Entries, BOMs, Work Orders, Orders, Receipts, Deliveries and Invoices.",
        ],
      },
    ],
  },
  {
    slug: "barcodes",
    title: "Barcodes & Traceability",
    area: "Stock",
    open: "/stock/items",
    summary:
      "Every unit gets its own barcode — and the None / Batch / Serial tracking choice.",
    sections: [
      {
        heading: "Every unit has its own barcode",
        body: [
          "Besides the item-level barcode (which identifies the product type), every individual unit you take into stock gets its own unique barcode — automatically, on receipt. So 10 helmets received become 10 scannable units, not just “10 helmets”.",
          "Units are minted whenever stock comes in: a Purchase Receipt (against a PO), a direct-purchase Stock Entry, or opening stock on the item form. You never have to type them.",
        ],
      },
      {
        heading: "The three tracking modes (set on the Item)",
        list: [
          "None — ordinary countable goods. Each unit still gets an auto barcode (e.g. ITEM-U-000001); units are interchangeable, with no expiry.",
          "Batch / lot — units move in lots that share one code and expiry; issue is first-expiry-first-out. Use for perishables or recall-by-lot (oil, coolant, cells).",
          "Serial — you control each unit's real identifier (a prefix, or the manufacturer serial) for individual lifecycle tracking (warranty, which unit went to whom). Use for motors, batteries, vehicles.",
        ],
      },
      {
        heading: "Where to see & print them",
        list: [
          "Open an Item → the “Units & barcodes” tab (or “Serial numbers” for serial items) lists every unit with its barcode, warehouse and status. The top of the item shows In-stock / Available counts.",
          "Batch items → the “Batches” tab lists each lot; open a lot to see the units it contains.",
          "“Print labels” (on the item, a batch, or a stock entry/receipt) prints a sheet of per-unit barcode labels to stick on the goods.",
        ],
      },
      {
        heading: "Different specs of the same product → use Variants",
        body: [
          "When one product comes in several specs — a battery in 60V·60A, 60V·50A, 72V·60A, 72V·50A — don't make one item. Make a variant template: on the item tick “Has variants (template)”, add the attributes (Voltage → 60V, 72V and Ampere → 50A, 60A), save, then “Generate Variants”.",
          "Each combination becomes its own item with its own code (BATTERY-60V-60A, BATTERY-72V-50A, …), and therefore its own set of unit barcodes (BATTERY-60V-60A-U-000001, …). Scanning any unit resolves to exactly the right spec — no two variants ever share a barcode.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Receiving stock creates units; issuing, consuming or delivering stock marks them off (FIFO). The on-hand count on an item always matches the number of in-stock units.",
        ],
      },
    ],
  },
  {
    slug: "rejections",
    title: "Rejections / Damage",
    area: "Stock",
    open: "/stock/rejections",
    summary:
      "Pull defective stock out of sellable inventory, then scrap it or restore it.",
    sections: [
      {
        heading: "What it's for",
        body: [
          "When a unit turns out defective — found on the production line, during a service job, on inbound inspection, or returned by a customer — it shouldn't sit in sellable stock. The Rejections / Damage page is where you take it out, record why, and then decide what happens to it.",
        ],
      },
      {
        heading: "Report damage",
        body: [
          "“Report damage” asks for the item, the warehouse it's in, how many, where the defect was found, and a short note. The quantity moves into a Damaged hold: it's still physically on hand, but it drops out of Available, so it can't be reserved, sold or issued.",
          "This is non-destructive — nothing leaves inventory yet and the stock value is untouched. It just stops the bad stock being used while someone decides.",
        ],
      },
      {
        heading: "Then: scrap or restore",
        list: [
          "Scrap — the unit is a write-off. The quantity leaves inventory for good (a Stock Write-Off ledger entry) and its value comes off the books. On-hand drops; Available is unchanged (it was already held).",
          "Restore — it was repaired, or reported in error. The quantity goes back into Available stock.",
        ],
      },
      {
        heading: "Replacing a rejected unit",
        body: [
          "Marking a unit damaged doesn't issue a replacement by itself — it just frees the production line or job from the bad stock. Issue a fresh one the normal way (an Item Request, or a Material Issue / transfer from the store), so the replacement is tracked like any other movement.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Everything shows on the item too: the Stock tab lists the Damaged hold, and the item's lifetime flows show a “Written off” line once stock has been scrapped. Reporting damage raises a Stock · warning notification; scrapping raises a Stock · info one.",
        ],
      },
    ],
  },
  {
    slug: "warehouses",
    title: "Warehouses",
    area: "Stock",
    open: "/stock/warehouses",
    summary: "Stock locations — and the racks & bins inside each.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Warehouse is any place you hold stock: a store, a transit area, a finished-goods room, a quarantine area. Stock is always counted per item per warehouse.",
          "The landing page is a card grid of warehouses with their rack and bin counts; open a card for that warehouse's full detail. (Racks and Bins are no longer separate menus — they live inside the warehouse.)",
        ],
      },
      {
        heading: "Racks & bins (on the warehouse)",
        list: [
          "A warehouse holds Racks (e.g. “A”); a rack holds Bins (e.g. “A-1-03”). Add either from the warehouse detail via a modal — no page hopping.",
          "A bin is a location label, not a quantity — on-hand is tracked per warehouse on Stock Balance.",
          "Deleting a rack/bin asks to confirm; if it's in use (rack has bins, or bin holds items) it's refused and the reason shows in the dialog.",
          "On an Item, set its Physical location (warehouse · rack · bin) so staff know where to find / put it.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Every stock movement names a warehouse. Transfers move stock between two warehouses; receipts/deliveries name the warehouse goods arrive into or ship from; QC-quarantined goods post to a separate quarantine warehouse.",
        ],
      },
    ],
  },
  {
    slug: "item-requests",
    title: "Item Requests",
    area: "Stock",
    open: "/stock/item-requests",
    summary:
      "Every demand on stock — raised, approved, reserved, then fulfilled the right way.",
    sections: [
      {
        heading: "The flow",
        body: [
          "Anyone who needs stock raises an Item Request against a source warehouse. A reviewer approves it (fully or partly — only what's actually available), which reserves the approved quantity so it can't be taken by someone else. Fulfilling it then moves the stock and marks the request done.",
        ],
      },
      {
        heading: "Who it's for (channel)",
        list: [
          "Manufacturing / Internal — consumed in-house (a Material Issue).",
          "Dealer / Distributor — transferred into the dealer's warehouse (a Stock Transfer / consignment).",
          "Independent customer — a commercial sale (a Delivery Note).",
        ],
      },
      {
        heading: "Why it's going out (usage — the bifurcation)",
        body: [
          "On top of the channel, each request carries a Usage that decides how it's booked when fulfilled — so a free warranty repair is never booked as a sale, and defective stock is never shipped:",
        ],
        list: [
          "For sale — the customer pays. An independent-customer sale posts a Delivery Note AND raises the customer's Sales Invoice (billing happens with the delivery); a dealer gets a Stock Transfer (consignment).",
          "Warranty service — under warranty, no charge. Always a Material Issue (consumed free), even for a customer — no revenue is booked.",
          "Reject — the stock is defective. It's written off inventory (a Stock Write-Off), not delivered anywhere.",
          "As per channel — leave Usage unset to keep the plain channel behaviour.",
        ],
      },
      {
        heading: "Short on stock",
        body: [
          "Approve only reserves what's available; if that's less than requested the request shows as partly approved, and the shortfall is a candidate for a purchase or a production run.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Raise a request — anyone with Stock access who needs stock (e.g. Store, or Production for a build).",
          "Approve / reject — a Store reviewer (Stock access) or Admin; approving reserves the available quantity.",
          "Fulfil — a Store user; posts the movement per the chosen usage (sale → Delivery + Invoice, warranty → free Material Issue, reject → Write-Off).",
        ],
      },
    ],
  },
  {
    slug: "stock-entry",
    title: "Stock Entry",
    area: "Stock",
    open: "/stock/stock-entry",
    summary: "Record internal stock movements.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Stock Entry records stock moving inside your own company — not buying or selling. It's the general-purpose way to add, remove, move, or transform stock.",
        ],
      },
      {
        heading: "The five purposes",
        list: [
          "Material Receipt — bring stock in without a purchase (opening stock, found items).",
          "Material Issue — take stock out without a sale (used, damaged, scrapped).",
          "Material Transfer — move stock from one warehouse to another.",
          "Manufacture — consume raw materials and produce a finished item.",
          "Repack — repackage the same goods (1 kg bag → 10 × 100 g).",
        ],
      },
      {
        heading: "How it works",
        body: [
          "Create a Draft, add the items, warehouses and quantities, then Submit — only then does stock actually change. Cancel reverses everything.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "On submit it writes lines to the Stock Ledger and updates the Stock Balance (with moving-average cost). A Work Order automatically creates a Manufacture-type Stock Entry.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create & submit — Store (Stock access).",
          "Approve — a Stock reviewer or Admin. Editing a pending/approved entry sends it back for re-approval, so what posts to stock is what was approved.",
        ],
      },
    ],
  },
  {
    slug: "stock-reconciliation",
    title: "Stock Reconciliation",
    area: "Stock",
    open: "/stock/reconciliation",
    summary: "Fix stock records after a physical count.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A reality check. You physically count a shelf and tell the system the real number; it snaps its records to match and logs the difference.",
          "Unlike a Stock Entry (where you enter a change like +5 or −3), here you enter the final counted total and the system works out the gap.",
        ],
      },
      {
        heading: "How you find a mismatch",
        body: [
          "The system can't see your shelf — it only knows the “book” number from recorded documents. You discover differences by doing a physical count (a “stock take”) and comparing it to the Stock Balance report.",
        ],
      },
      {
        heading: "How it works",
        list: [
          "Open Stock Balance to see the system's current numbers.",
          "Count the shelves for real.",
          "Create a Reconciliation → item + warehouse + counted qty.",
          "Submit — the detail shows Counted vs Was vs Difference, and stock is adjusted.",
          "Cancel restores the pre-count snapshot.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Perform the count and submit the reconciliation — Store (Stock access) or Admin; the adjustment posts to the ledger.",
        ],
      },
    ],
  },
  {
    slug: "stock-ledger",
    title: "Stock Ledger",
    area: "Stock",
    open: "/stock/ledger",
    summary: "The permanent history of every stock movement.",
    sections: [
      {
        heading: "What it is",
        body: [
          "The audit trail — one line for every single stock change, newest first. Think of it as your bank statement for inventory. It's read-only; lines are written automatically whenever a document is submitted.",
        ],
      },
      {
        heading: "What each line shows",
        list: [
          "When, which item, which warehouse.",
          "Voucher — the document that caused it (click it to open that document).",
          "In/Out — the movement (+ or −) and the running balance after it.",
          "Valuation rate and stock value at that moment.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Every receipt, delivery, stock entry and reconciliation lands here. The Stock Balance is simply the running total of these lines.",
        ],
      },
    ],
  },
  {
    slug: "stock-balance",
    title: "Stock Balance",
    area: "Stock",
    open: "/stock/balance",
    summary: "On-hand quantity, value and ageing in one place.",
    sections: [
      {
        heading: "What it is",
        body: [
          "The live number per item per warehouse — the “account balance” built from the Stock Ledger. Read-only.",
          "Stock Ageing is folded in here too, so one screen answers: what do I have, what's it worth, and how old is it.",
        ],
      },
      {
        heading: "The columns",
        list: [
          "Actual — what's physically on hand now.",
          "Reserved — already held for open Sales Orders / released Work Orders.",
          "Available — Actual − Reserved (what you can actually use).",
          "Ordered — on the way in from open Purchase Orders.",
          "Projected — Actual + Ordered − Reserved (what you'll really have soon).",
          "Age & Age band — days since the oldest unconsumed receipt (FIFO), bucketed 0–30 / 31–90 / 91–180 / 180+.",
          "Val. Rate & Stock Value — average cost and money on the shelf.",
        ],
      },
      {
        heading: "How you use it",
        body: [
          "Your go-to for “how much do I have, and is it enough?” — and the sheet you print before a physical count / reconciliation.",
          "Tap an age-band chip (e.g. 180+) to instantly see slow-moving / dead stock and its value. The old Stock Ageing menu now opens this filtered view.",
        ],
      },
    ],
  },
  // ---------------- Manufacturing ----------------
  {
    slug: "bom",
    title: "Bill of Materials (BOM)",
    area: "Manufacturing",
    open: "/manufacturing/bom",
    summary: "The recipe that defines what makes a product.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A BOM lists the raw materials (and sub-assemblies) needed to make one unit of a finished item — the recipe.",
          "BOMs can be multi-level: a component can itself have a BOM. On submit, the system “explodes” the recipe down to the underlying raw materials and totals the cost.",
        ],
      },
      {
        heading: "How it works",
        list: [
          "Pick the finished item and the quantity it produces.",
          "Add component items with quantities and rates; each component can list alternate items.",
          "Scrap % — an optional per-component wastage allowance. Material Planning adds it to the gross requirement (e.g. a battery at 2% means 50 scooters need 51 batteries).",
          "Submit for approval → a different reviewer approves to activate it (maker-checker; approving supersedes older versions and logs to the Audit Log). Revise an approved BOM to start a new version.",
          "Download the BOM as a PDF from its detail page.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create / edit / submit the draft — Production (or R&D). They pick existing Stock items; they can't create new items while building a BOM.",
          "Approve & release — Super Admin only. Production cannot approve its own BOM; non-admins see “Awaiting super-admin approval” instead of the button. Enforced on the server, not just hidden.",
          "Reject back to draft — the person who drafted it (or Super Admin).",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "An approved BOM feeds Material Planning, Production Plans and Work Orders. Open an active BOM and use “Create Work Order” to start production with it pre-filled.",
        ],
      },
    ],
  },
  {
    slug: "work-order",
    title: "Work Order",
    area: "Manufacturing",
    open: "/manufacturing/work-order",
    summary: "The job that consumes materials and produces finished goods.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Work Order is an instruction to make a quantity of a product using a BOM. It knows the materials required and tracks reserved, consumed and produced quantities plus work-in-progress (WIP) value.",
        ],
      },
      {
        heading: "The shop-floor flow",
        list: [
          "Create from a BOM and quantity; set the source (raw) and finished-goods warehouses.",
          "Release & reserve — soft-holds the components at the source so they can't be used elsewhere.",
          "Issue materials — consumes components (full or per-line) at moving-average cost and builds up WIP value.",
          "Receive FG — receives finished goods, valued from WIP; the final receipt trues up any leftover value and frees unused holds.",
          "Backflush finish — a one-shot shortcut that consumes materials and receives goods together, when you don't need the separate steps.",
        ],
      },
      {
        heading: "Shortfall — returning unused material",
        body: [
          "Production often uses less than was issued. The Required Materials table tracks issued / consumed / returned / scrap per component, and shows how much is still unused. “Return all unused” sends every leftover component back to the store in one click (it re-enters available stock and reverses its WIP value); “Return some” / “Scrap” handle partial cases.",
          "Return the unused material before you complete the order — if you receive the final goods (or backflush) while material is still unused, that leftover is booked as consumed. The receipt screens warn you when that's about to happen.",
          "Each Work Order reserves and issues its own material — lines never share a pool. A component held or issued to one order isn't available to another, so two orders can't both claim the same stock.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Pulls its recipe from a BOM, uses the Reservations engine for component holds, and posts Material Issue / Manufacture Stock Entries you can open from the Work Order. Production Plans can generate Work Orders in bulk.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create, release, issue materials and receive finished goods — Production (Manufacturing access); R&D or Admin can too. No separate approval step here — the BOM it runs was already approved & released by the Super Admin.",
        ],
      },
    ],
  },
  {
    slug: "material-planning",
    title: "Material Planning",
    area: "Manufacturing",
    open: "/manufacturing/material-planning",
    summary: "Quick check: can I build X of this, and what's short?",
    sections: [
      {
        heading: "What it is",
        body: [
          "A live calculator: pick one approved BOM and a target quantity to see what materials you'd need, what you have, what's already on the way, and what's still short.",
          "It recomputes every time. You can also Save plan to freeze the numbers as a snapshot (see below).",
        ],
      },
      {
        heading: "What it shows (per material)",
        list: [
          "Required — per-unit from the BOM × your quantity.",
          "Available — usable stock now = on-hand − held (QI/blocked) − reserved.",
          "Incoming — confirmed supply already on the way (open approved Purchase Orders).",
          "Net short — what's still missing after available + incoming; this drives the suggested action.",
          "Buildable now — the most finished units makeable from current stock (limited by the scarcest material).",
        ],
      },
      {
        heading: "The three statuses (and why they flip)",
        list: [
          "🟢 Available — enough in stock; do nothing.",
          "🟡 Await receipt — short now, but open POs already cover it; just wait.",
          "🔴 Purchase — still short after incoming supply; you must buy more.",
          "The header is the worst line: Can build / Incoming covers / Must procure — it changes with the quantity you ask for (small qty you can cover = Can build; more than you hold = Must procure).",
        ],
      },
      {
        heading: "Saving & acting on a plan",
        body: [
          "Save plan freezes the current calculation as an immutable snapshot (it won't change when stock moves later). Saved runs live under Saved plans.",
          "From a saved plan showing Must procure, Create draft POs turns the shortages into draft Purchase Orders — one per preferred approved supplier, sized up to each item's minimum order qty. Items with no approved supplier are listed as skipped, not silently dropped.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "BOM → Material Planning → (Create draft POs) → Purchase Order → receive stock. It answers “can I build X?” and hands the shortfall straight to procurement. To actually build, use a Production Plan → Work Order.",
        ],
      },
    ],
  },
  {
    slug: "production-plans",
    title: "Production Plans",
    area: "Manufacturing",
    open: "/manufacturing/production-plans",
    summary: "Schedule many finished goods and raise their Work Orders at once.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A saved plan (Draft → Submitted) listing several finished items × quantities over a date window. Unlike Material Planning, it covers many items and creates documents.",
        ],
      },
      {
        heading: "How it works",
        list: [
          "Add lines (finished item + quantity); the active approved BOM for each is resolved automatically.",
          "It aggregates material requirements across every line — shared materials are summed and netted against stock once — so you see the true combined shortage.",
          "Generate work orders — raises one Work Order per line in a single click (re-running won't duplicate; lines with no approved BOM are flagged).",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Sits between demand and the shop floor: BOM → Production Plan → Work Orders → reserve/issue/receive.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create the plan and generate its Work Orders — Production (Manufacturing access); R&D or Admin can too. The finished items offered are products (finished goods) with an approved BOM.",
        ],
      },
    ],
  },
  // ---------------- Buying ----------------
  {
    slug: "suppliers",
    title: "Suppliers",
    area: "Buying",
    open: "/buying/suppliers",
    summary: "Vendor master with approval, terms and documents.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Supplier is a party you purchase from — named on Purchase Orders, Receipts and Purchase Invoices. Each has a generated code (SUP-00001).",
        ],
      },
      {
        heading: "The master",
        list: [
          "Identity — legal name, code, category/group, GSTIN and PAN. GSTIN/PAN are format-validated when entered, and duplicates are rejected across suppliers.",
          "Contact & address — contact person, phone, email, full address.",
          "Commercial terms — payment terms, credit period, credit limit, min order qty, delivery terms, currency (see “How the terms are used”).",
          "Bank details (restricted) — bank name, account number, IFSC + a Finance “verified” flag.",
          "Documents — PAN, GST certificate, incorporation/partnership deed, Udyam, trade licence, address proof, cancelled cheque, bank details, signatory ID, authorisation letter, company profile, etc. Attach them during creation or later from the supplier page (none are mandatory).",
          "Supplied items — which items they provide, with supplier SKU, lead time, price and per-item minimum order qty.",
        ],
      },
      {
        heading: "How the commercial terms are used",
        body: [
          "Most terms are master-data reference today — they inform the buyer and are meant to print on the PO. The one that drives automation is the per-item Minimum Order Qty: when Material Planning drafts a PO, it rounds the quantity up to that minimum.",
          "Payment terms, credit period, supplier credit limit and delivery terms are recorded but not yet auto-applied (credit-limit enforcement currently lives on the customer/sales side, not buying).",
        ],
      },
      {
        heading: "Restricted fields (who sees what)",
        body: [
          "Bank account number, IFSC and PAN are financial PII: they're shown in full only to Finance (Accounts) and Admin. Other roles see a masked tail (e.g. ••••••7890).",
          "A guard ensures a non-finance user editing the form can never overwrite the real stored value with the masked one.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create the supplier — R&D (Procurement).",
          "Approve / reject — Director (or Admin). A supplier that has bank details needs Finance (Accounts) to verify & approve them; Admin can always approve.",
          "Separation of duties (maker-checker): the approver must be a DIFFERENT person than the creator — staff workflows need at least two people. Admin is exempt (owner override). Enforced on the server, not just hidden buttons.",
          "Status rules: Approve/Reject only from Draft or Rejected; Suspend only from Approved; Reactivate only from Suspended.",
          "Only Approved suppliers can be selected on new Purchase Orders.",
        ],
      },
      {
        heading: "Rejections — where the data lives & who sees it",
        list: [
          "The reason is saved on the supplier as its current state and shown as a red “Rejected: …” banner. Approving later clears it.",
          "It's also written permanently to the Audit Log (entity Supplier, action REJECTED, with the reason, who did it and when) — append-only, never cleared.",
          "Visibility: the banner is seen by anyone with View access to Buying; the Audit Log entry is seen by Accounts / Admin.",
        ],
      },
      {
        heading: "Performance",
        body: [
          "Finance verifies bank details separately from approval. The detail page shows performance — orders, purchase value, on-time delivery %, average delay and rejection rate (from receipt QC) — plus related POs, receipts and (finance-only) payment history.",
        ],
      },
    ],
  },
  {
    slug: "purchase-order",
    title: "Purchase Order",
    area: "Buying",
    open: "/buying/purchase-order",
    summary: "Approved order to a supplier, with tax and revisions.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Purchase Order (PO) is a promise to buy — items, quantities and agreed prices. It isn't stock yet; an approved PO shows its quantity as “Ordered” (incoming) on Stock Balance.",
        ],
      },
      {
        heading: "Approval & tax",
        body: [
          "Create a draft, then Submit for approval → the approver Approves (which opens the order for receiving) or Rejects with a comment.",
          "A header tax % produces Net → Tax → Grand Total.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create / submit the PO — R&D (Procurement).",
          "Approve a PO under ₹5,00,000 — Director (or Admin).",
          "Approve a PO at/above ₹5,00,000 — Finance (Accounts) or Admin — a real gate, not just a flag.",
          "Separation of duties: the approver must be a different person than the creator (Admin exempt). The maker sees “Awaiting Director / Finance approval” instead of the button; the rule is server-enforced.",
          "Reject back to draft — the maker or the approver.",
        ],
      },
      {
        heading: "Revisions & tracking",
        list: [
          "Revise an open PO (before any goods arrive) — each revision is version-stamped in the history.",
          "Close an order early to stop expecting the balance.",
          "Track receipt status (Open / Partially / Fully Received) and filter Outstanding or Delayed orders. Tag the requirement source (Manual / Low Stock / BOM / Work Order).",
        ],
      },
      {
        heading: "How it connects",
        body: ["Links an approved Supplier + Items; fulfilled by a Purchase Receipt, billed by a Purchase Invoice."],
      },
    ],
  },
  {
    slug: "purchase-receipt",
    title: "Purchase Receipt",
    area: "Buying",
    open: "/buying/purchase-receipt",
    summary: "Goods received, with QC, quarantine and returns.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Purchase Receipt records goods actually received against a PO (or standalone). Submitting it raises stock at the purchase cost and fulfils the PO.",
        ],
      },
      {
        heading: "Quality control",
        list: [
          "Each line splits into Accepted / Rejected / Quarantine / Damaged (against the ordered qty, with an excess flag).",
          "Accepted stock enters the usable warehouse; quarantine goes to a separate Quarantine warehouse (held, unavailable); rejected isn't stocked.",
          "Assign accepted stock to a storage bin.",
        ],
      },
      {
        heading: "Units & costing",
        body: [
          "A line can be received in an alternate purchase unit (e.g. “2 Box”). On posting, the system converts it to the item's stock unit using the item's UOM conversion — so “2 Box @ ₹120” with 12/Box stocks 24 units at ₹10 each. Serial-tracked items stay 1:1.",
          "On “Submit & post”, each accepted unit is added to stock and gets its own unique barcode (see Barcodes & Traceability). Until it's posted (Draft), nothing hits your inventory.",
          "Posting also takes an advisory lock and claims the receipt atomically, so a double-click or retry can't post stock twice.",
        ],
      },
      {
        heading: "Returns",
        body: [
          "Return accepted goods to the supplier from a submitted receipt — this issues the stock back out and re-opens the PO line. Rejected quantities feed the supplier's rejection rate.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Record the receipt and run QC (accept / reject / quarantine / damaged), then post it — a user with Buying access (R&D / Procurement, or Admin), against an approved PO.",
          "Raise a return to the supplier from a submitted receipt — same Buying access.",
        ],
      },
    ],
  },
  // ---------------- Selling ----------------
  {
    slug: "crm",
    title: "CRM — Leads to Bookings",
    area: "Selling",
    open: "/crm",
    summary:
      "The sales pipeline: capture leads, follow up, book test drives, convert to bookings.",
    sections: [
      {
        heading: "What it is",
        body: [
          "The CRM tracks a customer from first enquiry to a confirmed booking. It sits before Sales Orders and Deliveries and feeds them.",
        ],
      },
      {
        heading: "The pipeline",
        list: [
          "Leads — a prospective buyer and the vehicle they want; assign a salesperson and move through stages.",
          "Follow-ups — scheduled call / visit / message reminders against a lead, so nothing is dropped.",
          "Test drives — book a vehicle and slot for a lead, then record the outcome.",
          "Bookings — a committed order (advance / token) that converts a won lead into the sales flow.",
        ],
      },
      {
        heading: "Also here",
        list: [
          "Customers — the CRM view of the customer master (same customers used in Selling).",
          "Performance & Coverage — pipeline analytics and dealer / territory coverage.",
          "Notifications — CRM reminders and alerts.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "A won Lead becomes a Booking, which flows into a Sales Order → Delivery Note. Customers created here are the same ones billed in Accounts — and a customer must be Approved before it can be picked on an order (see Customers).",
        ],
      },
    ],
  },
  {
    slug: "customers",
    title: "Customers",
    area: "Selling",
    open: "/selling/customers",
    summary: "Customer master with classification, credit and approval.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Customer is named on Sales Orders, Delivery Notes and Sales Invoices, with a generated code (CUST-00001).",
        ],
      },
      {
        heading: "The master",
        list: [
          "Classification — Dealer / Distributor / Fleet / Institutional; optional link to a network Dealer.",
          "Commercial terms — price list, discount %, payment terms, credit limit, currency.",
          "GSTIN and PAN (format-validated; duplicates rejected), contacts, addresses and documents (dealership agreement, GST, verification).",
          "PAN is masked for non-finance roles, like supplier bank details.",
        ],
      },
      {
        heading: "Approval & credit",
        body: [
          "Sales creates the customer; a different manager approves (maker-checker; Finance signs off credit terms). Only approved customers appear on new Sales Orders, and every approve/reject/suspend/reactivate is written to the Audit Log.",
          "The credit limit is actively enforced: a Sales Order that would push the customer over their limit is blocked at approval unless Finance overrides it (see Sales Order).",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create the customer — Sales.",
          "Approve / reject — Director (or Admin). A customer with a credit limit needs Finance (Accounts) to approve the credit terms.",
          "The approver must differ from the creator (Admin exempt); only approved customers appear on new Sales Orders. Server-enforced.",
        ],
      },
    ],
  },
  {
    slug: "sales-order",
    title: "Sales Order",
    area: "Selling",
    open: "/selling/sales-order",
    summary: "Customer order with discount, credit check and backorder.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Sales Order (SO) captures what a customer wants at agreed prices. A header discount % then tax % give Net → Discount → Tax → Grand Total.",
        ],
      },
      {
        heading: "Approval, credit & reservation",
        body: [
          "Submit for approval → approve to reserve stock (so it isn't sold twice) and open the order for delivery. Approval checks the customer's credit — exposure (unpaid invoices + open orders + this order) vs their limit — and blocks over-limit orders unless a Finance override is applied.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create / submit the order — Sales.",
          "Approve a normal order — Director (or Admin).",
          "A credit-over-limit order OR a discount above 10% is an exception — Finance (Accounts) or Admin must approve it.",
          "Approver ≠ creator (Admin exempt); the maker sees “Awaiting Director / Finance approval”. Server-enforced.",
        ],
      },
      {
        heading: "Backorder",
        body: [
          "At approval, each line flags any shortage vs on-hand stock. Use the Backordered filter to drive those shortfalls into procurement or production. From an open SO, use “Create Delivery” to ship.",
        ],
      },
    ],
  },
  {
    slug: "delivery-note",
    title: "Delivery Note",
    area: "Selling",
    open: "/selling/delivery-note",
    summary: "Dispatch with transport, tracking and dealer receipt.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Delivery Note records goods leaving for the customer. Submitting it reduces stock, captures cost of goods delivered (COGS), and fulfils the Sales Order.",
        ],
      },
      {
        heading: "Dispatch & tracking",
        list: [
          "Capture per-EV VIN / motor / battery serials and transport details (transporter, vehicle, driver, destination).",
          "Serial-tracked lines dispatch the exact VIN/serial named on the line (not just any unit); over-dispatch beyond the Sales Order's open quantity is blocked.",
          "A line can be entered in a sale unit (e.g. “Box”): the note keeps the entered units, while stock, the SO and serials move in base units.",
          "Lifecycle after submit: Dispatch → In Transit → Delivered, tracked separately from the stock posting.",
          "The dealer confirms receipt (who received it); flag a delivery exception for shortage, damage or rejected delivery.",
        ],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Prepare the delivery note — the warehouse / Sales desk.",
          "Authorize the actual dispatch (the point goods leave) — Director (or Admin) only; the preparer sees “Awaiting Director to authorize dispatch”.",
          "Confirm receipt — the dealer, at their end.",
        ],
      },
      {
        heading: "How it connects",
        body: ["Created against an SO (quantities pre-filled) or standalone; billed by a Sales Invoice."],
      },
    ],
  },
  // ---------------- Accounts ----------------
  {
    slug: "audit-log",
    title: "Audit Log",
    area: "Accounts",
    open: "/accounts/audit-log",
    summary: "Who approved, rejected, suspended or cancelled which document — and why.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A single, human-readable governance trail across the whole app. Every maker-checker decision is recorded here: the document, the action, who did it, when, and the reason (for rejections).",
        ],
      },
      {
        heading: "What's captured",
        list: [
          "Suppliers & Customers — approve / reject / suspend / reactivate.",
          "Purchase Orders & Sales Orders — approve / reject.",
          "BOMs — approve / reject.",
          "Dealership — subsidy, warranty and job-card approvals.",
          "Each entry stores the actor, timestamp, a link to the document, and the reason where one applies.",
        ],
      },
      {
        heading: "How it works",
        body: [
          "The audit entry is written inside the same database transaction as the state change it describes, so the trail can never drift from what actually happened. The log is append-only — entries are never edited or deleted.",
          "Distinct from the Outbox (which carries machine integration events); this is the compliance trail a person reads.",
        ],
      },
    ],
  },
  {
    slug: "chart-of-accounts",
    title: "Chart of Accounts",
    area: "Accounts",
    open: "/accounts/chart",
    summary: "The list of accounts money is recorded against.",
    sections: [
      {
        heading: "What it is",
        body: [
          "Your bookkeeping “buckets” — Cash, Bank, Debtors, Creditors, Sales, COGS, and so on — grouped under the five roots: Asset, Liability, Income, Expense, Equity.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Every accounting entry hits two accounts (a debit and a credit). Invoices and payments post to these accounts automatically.",
          "The dealership side posts here too: a vehicle delivery credits Vehicle Sales (and Accessory Sales for extras), and a completed service job card credits Service Income — all against Debtors.",
        ],
      },
    ],
  },
  {
    slug: "sales-invoice",
    title: "Sales Invoice",
    area: "Accounts",
    open: "/accounts/sales-invoice",
    summary: "The bill you raise to a customer.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Sales Invoice records that a customer owes you money (a receivable). Submitting it posts the accounting entries (debit Debtors, credit Sales).",
        ],
      },
      {
        heading: "How it connects",
        body: ["Settled by a Payment Entry; its outstanding amount shows on the Dashboard and ages until paid."],
      },
      {
        heading: "Who does what (roles)",
        list: [
          "Create & post — Finance (Accounts) or Admin. Some sales invoices are raised automatically when an independent-customer delivery is posted.",
        ],
      },
    ],
  },
  {
    slug: "purchase-invoice",
    title: "Purchase Invoice",
    area: "Accounts",
    open: "/accounts/purchase-invoice",
    summary: "A supplier's bill you record.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Purchase Invoice records that you owe a supplier money (a payable). Submitting it posts the accounting entries.",
        ],
      },
      {
        heading: "How it connects",
        body: ["Settled by a Payment Entry; its outstanding amount is your payables."],
      },
      {
        heading: "Who does what (roles)",
        list: ["Record & post the supplier's bill — Finance (Accounts) or Admin."],
      },
    ],
  },
  {
    slug: "payment-entry",
    title: "Payment Entry",
    area: "Accounts",
    open: "/accounts/payment-entry",
    summary: "Money received or paid out.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Payment Entry records cash/bank movement: Receive (money in from a customer) or Pay (money out to a supplier). It settles the related invoice's outstanding amount.",
        ],
      },
      {
        heading: "How it connects",
        body: ["Moves money between a cash/bank account and a party; posts to the General Ledger."],
      },
      {
        heading: "Who does what (roles)",
        list: ["Record money in / out and settle invoices — Finance (Accounts) or Admin."],
      },
    ],
  },
  {
    slug: "general-ledger",
    title: "General Ledger",
    area: "Accounts",
    open: "/accounts/general-ledger",
    summary: "The history of every accounting entry.",
    sections: [
      {
        heading: "What it is",
        body: [
          "The money version of the Stock Ledger — one line per debit or credit, newest first, each traceable to the voucher that created it. Read-only.",
        ],
      },
      {
        heading: "How it connects",
        body: ["Every invoice and payment writes here. The Trial Balance summarises it into one balance per account."],
      },
    ],
  },
  {
    slug: "trial-balance",
    title: "Trial Balance",
    area: "Accounts",
    open: "/accounts/trial-balance",
    summary: "Closing balance per account — proof the books balance.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A summary of every account's closing balance. Total debits must equal total credits — if they do, the books are balanced (double-entry is intact).",
        ],
      },
    ],
  },

  // ---------------- Dealership (EV DMS) ----------------
  {
    slug: "dealership",
    title: "Dealership — start here",
    area: "Dealership",
    open: "/dms/vehicles",
    summary:
      "The EV dealer side — selling, servicing and warrantying individual vehicles.",
    sections: [
      {
        heading: "The big picture",
        body: [
          "The Dealership module manages actual EV units — each a unique vehicle with its own VIN, battery and motor. It sits on top of the generic ERP and reuses its stock + accounting.",
          "Two different journeys happen to every vehicle: you sell it ONCE, and you service it MANY times after.",
        ],
      },
      {
        heading: "Vehicle vs Item — the key idea",
        body: [
          "A Vehicle is a unique, serialized unit, tracked one-by-one by VIN. An Item is generic stock, counted by quantity (150 wheels, 40 chargers).",
          "Spare parts and accessories are Items. They attach to a specific vehicle only through a document — an accessory line at delivery, or a part on a service job card.",
        ],
      },
      {
        heading: "Sell once, service forever",
        list: [
          "Lifecycle — selling a NEW vehicle: warehouse → allocated → in transit → at dealer → PDI → delivered. Happens once.",
          "Job Card — servicing/repairing the vehicle LATER: happens again and again over its life.",
          "Warranty — coverage registered at the sale; claims raised when a component fails.",
          "Subsidy — a government/OEM EV incentive claimed for the sale.",
        ],
      },
    ],
  },
  {
    slug: "vehicles",
    title: "Vehicles & Lifecycle",
    area: "Dealership",
    open: "/dms/vehicles",
    summary: "Each EV unit and its journey from the warehouse to the customer.",
    sections: [
      {
        heading: "What a vehicle is",
        list: [
          "VIN — the vehicle's unique id (like a chassis number).",
          "Motor serial & Battery serial — exactly which motor/battery is in this car (vital for warranty and recalls).",
          "Battery State of Health (SoH) — the battery's condition as a %.",
          "Model, variant, colour, purchase/selling rates, and a photo.",
        ],
      },
      {
        heading: "The lifecycle — selling a new vehicle",
        body: [
          "A vehicle moves through stages, one step at a time. You advance it with the action button on its detail page; every step is recorded in the timeline, so you always know where each car is.",
        ],
        list: [
          "At Warehouse — arrived at your store, not assigned yet.",
          "Allocated — assigned to a dealer (allocate the oldest-received first — FIFO).",
          "In Transit — shipped to the dealer.",
          "At Dealer — arrived at the showroom.",
          "PDI Passed — Pre-Delivery Inspection passed (a checklist: brakes, battery, lights…). Must pass before delivery.",
          "Delivered — handed over to the customer.",
        ],
      },
      {
        heading: "Delivery posts to the books",
        body: [
          "On Deliver you record the customer and any accessories sold (helmet, floor mat…). Accessories are issued from stock, and the whole sale posts to the ledger: Debtors Dr, Vehicle Sales Cr (plus Accessory Sales Cr for the extras).",
        ],
      },
    ],
  },
  {
    slug: "pdi",
    title: "Pre-Delivery Inspection (PDI)",
    area: "Dealership",
    open: "/dms/vehicles",
    summary:
      "The full quality workspace run on a vehicle before it is handed over.",
    sections: [
      {
        heading: "What the PDI is",
        body: [
          "A PDI is the staffed quality check every vehicle goes through before delivery. It lives on the vehicle's PDI tab (alongside Transport and Handover) — open the vehicle, go to the PDI tab and start it. The standard checklist and the four sign-off roles are seeded automatically — no setup needed.",
        ],
        list: [
          "Checklist — grouped checks (exterior, battery & electrical, mechanical, interior, road test, documents). Mark each Pass, Fail or N/A.",
          "Photo documentation — attach photos as evidence of condition.",
          "Punch list — log defects found, each with a severity and an assignee, and track them to Resolved.",
          "Sign-off — Technician, Service Advisor, Quality Manager and Dealer Manager each sign.",
          "Activity log — every change is recorded with who and when.",
        ],
      },
      {
        heading: "How the status works",
        body: [
          "The status is computed from the work, you don't set it by hand.",
        ],
        list: [
          "Scheduled — opened, nothing marked yet.",
          "In Progress — some checks done or a role has signed.",
          "Failed — every check decided but at least one is a Fail (flip the item back to Pass to recover).",
          "Signed Off — every check passed AND all four roles signed. This is the gate that clears the vehicle.",
          "Cancelled — abandoned; the PDI becomes read-only. You can open a fresh one for the vehicle.",
        ],
      },
      {
        heading: "It advances the vehicle",
        body: [
          "When a PDI reaches Signed Off, a vehicle that is At Dealer moves forward to PDI Done automatically, and the move is written to the vehicle's own lifecycle timeline — so the showroom always knows which cars are cleared for handover.",
        ],
      },
    ],
  },
  {
    slug: "transport",
    title: "Transport / Gate Pass",
    area: "Dealership",
    open: "/dms/vehicles",
    summary:
      "Move a vehicle from the dealer-allocated stage to the showroom, with a condition record at both ends.",
    sections: [
      {
        heading: "One record, two ends of the journey",
        body: [
          "Open the vehicle and use the Transport tab. Dispatching an allocated vehicle creates a Gate Pass and moves it to In Transit; marking it arrived moves it to At Dealer. One record tracks the whole move.",
        ],
        list: [
          "Transport details — transporter, carrier/truck number, driver + phone, origin, destination and expected arrival.",
          "Condition at dispatch — a quick checklist (bodywork, lights, tyres, charge, documents) you mark OK / Damaged, plus photos.",
          "Condition on arrival — the same checks re-run at the dealer, with the receiver's name.",
          "Damage noted — any 'Damaged' mark is counted so transit damage is obvious.",
        ],
      },
      {
        heading: "Cancelling a dispatch",
        body: [
          "If a dispatch was a mistake, cancel the gate pass while it is in transit — the vehicle goes back to the Allocated stage and can be dispatched again. An arrived gate pass can't be cancelled.",
        ],
      },
    ],
  },
  {
    slug: "handover",
    title: "Customer Handover",
    area: "Dealership",
    open: "/dms/vehicles",
    summary: "The final step — hand the vehicle to the customer, properly.",
    sections: [
      {
        heading: "What the handover captures",
        body: [
          "After a vehicle passes PDI, open its Handover tab and start the handover. It is the controlled version of 'Deliver'.",
        ],
        list: [
          "Customer & payment — link or name the buyer, phone, payment status/mode and amount received.",
          "Handover checklist — documents (RC, invoice, insurance, warranty), keys & accessories, and final checks (cleaned, charged, walkthrough, plate).",
          "Photos — the handover moment / vehicle state.",
          "Customer sign-off — the customer confirms by name.",
        ],
      },
      {
        heading: "Completing the handover",
        body: [
          "Complete is only enabled once every check is done and the customer has signed. Completing runs the real delivery: the vehicle becomes Delivered, the sale posts to the ledger (Debtors Dr / Vehicle Sales + Accessory Sales Cr), fitted accessories are issued from stock and the OEM warranty is activated.",
        ],
      },
    ],
  },
  {
    slug: "dealers",
    title: "Dealers",
    area: "Dealership",
    open: "/dms/dealers",
    summary: "The dealerships in your network — and their portal logins.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Dealer is a dealership location — code, name, logo, cover banner, contact person, address, GSTIN. Vehicles, stock, allocations, warranties and CRM all reference the dealer, so it's the single source of truth for a dealership.",
          "The dealer detail page opens with a cover hero (logo + banner) and shows KPIs — vehicles assigned, delivered value, pipeline and open demand — plus charts and recent vehicles.",
        ],
      },
      {
        heading: "Dealer portal login (a dealer is also a user)",
        body: [
          "A dealership can have a login so it can sign into the self-service Dealer Portal. The dealer and its login are ONE linked thing — created and managed in one place, here under Dealers (not duplicated in Users).",
        ],
        list: [
          "New dealer — tick “Create a portal login”, give a login email, and leave the password blank to auto-generate it (shown once).",
          "Existing dealer — open Edit → Dealer portal login → create a login or Reset password.",
          "Every dealer also appears in Settings → Users (a dealer is a user too). If it has no login yet it shows as “No login”; its row links back here to the dealership.",
          "A dealership can have no login (managed internally) or a login — your choice.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Allocating a vehicle links it to a dealer. A dealer that still has vehicles assigned can't be deleted — disable it instead. The portal login lets the dealer view only their own stock, vehicles and requests.",
        ],
      },
    ],
  },
  {
    slug: "allocation",
    title: "Allocation",
    area: "Dealership",
    open: "/dms/allocation",
    summary: "Match in-stock vehicles to dealer demand — your policy, previewed before commit.",
    sections: [
      {
        heading: "What it is",
        body: [
          "Allocation decides which in-stock vehicle goes to which dealer. Dealers raise demand (allocation requests); the engine matches available units to those requests following the policy you set, and shows a preview before anything is committed.",
          "Run it from the “Auto-allocate” hero — review the plan, then confirm. Nothing changes until you confirm.",
        ],
      },
      {
        heading: "Allocation policy (admin-configurable)",
        list: [
          "Strategy — Priority first, then oldest (default); Oldest stock first (FIFO); or Newest first (LIFO). Each option explains itself on the page.",
          "Match variant too — the model always matches; turn this on to also require the same variant (colour/trim).",
          "Allow partial fulfilment — part-fill a request when stock is short, or skip it unless it can be filled in full.",
          "Safety stock (per model) — keep this many units of each model unallocated as a buffer.",
          "Max per dealer · per run — cap how many units one dealer gets in a single auto-allocate.",
          "Aging flag (days) — highlight stock sitting longer than this.",
        ],
      },
      {
        heading: "On a single vehicle",
        body: [
          "From a vehicle's page, Allocate to dealer/distributor shows a live FIFO signal (is this the oldest unit of its model?) and suggests the dealer with the top open request for that model — one click to use it.",
        ],
      },
      {
        heading: "Short on stock",
        body: [
          "When demand exceeds stock, the preview lists what's short. You can send a shortfall to Production from the request row.",
        ],
      },
    ],
  },
  {
    slug: "dealer-portal",
    title: "Dealer Portal",
    area: "Dealership",
    open: "/portal",
    summary: "The dealer's own self-service view — scoped to their dealership only.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A dealer-role login signs in and lands on their own portal. They see only their own dealership's data — never anyone else's. Internal staff don't see the portal; dealers can't reach internal modules.",
        ],
      },
      {
        heading: "What the dealer sees",
        list: [
          "Overview — their KPIs (vehicles, deliveries, pipeline, open demand) and quick links.",
          "My Stock — what they currently hold in their warehouse.",
          "Spare Parts — the parts & accessories catalogue with live availability and a detail page.",
          "My Requests — their stock requests and status, plus Raise a request.",
        ],
      },
      {
        heading: "How a login is created",
        body: [
          "From Dealers (DMS) — create the dealer with a login, or add one from the dealer's Edit page. The dealer changes their own photo, cover and password from My Account after signing in.",
        ],
      },
    ],
  },
  {
    slug: "my-account",
    title: "My Account",
    area: "Dealership",
    open: "/account",
    summary: "Your own profile and password — for every role, including dealers.",
    sections: [
      {
        heading: "What it is",
        body: [
          "Open it from the avatar menu (top-right) → My account. Every signed-in user — staff or dealer — manages their own profile here.",
        ],
      },
      {
        heading: "What you can change",
        list: [
          "Profile photo and a cover banner — shown in the header and across the platform (your initials show until you add a photo).",
          "Your display name.",
          "Password — enter your current password, then a new one (change-password, not a reset).",
        ],
      },
      {
        heading: "Admins",
        body: [
          "Admins manage staff logins in Settings → Users (create, set role, reset password). Dealer logins are managed on the dealership instead.",
        ],
      },
    ],
  },
  {
    slug: "job-cards",
    title: "Job Cards (Service)",
    area: "Dealership",
    open: "/dms/job-cards",
    summary: "A workshop service or repair visit for one vehicle.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Job Card is one service visit — like a garage job-sheet. It records the vehicle, the complaint, the parts used, the labour, and photos. A vehicle has many job cards over its life.",
        ],
      },
      {
        heading: "Parts + labour",
        list: [
          "Parts — Items consumed from stock (brake pads, coolant).",
          "Labour — the work done, as hours × rate.",
          "Photos — documentation of the job.",
        ],
      },
      {
        heading: "Completing it",
        body: [
          "On Complete, the parts are issued from the warehouse (stock goes down) and the bill posts to the ledger (Debtors Dr / Service Income Cr). Cancel reverses both. It stays in the vehicle's service history.",
        ],
      },
      {
        heading: "Service & Workshop",
        body: [
          "A job card can be assigned a Technician and a Service Bay, flagged as high-voltage work, and signed off with a Quality Check (who inspected it + a note). Starting a Service Appointment creates the job card for you with these already filled in.",
        ],
      },
    ],
  },
  {
    slug: "service-appointments",
    title: "Service Appointments",
    area: "Dealership",
    open: "/dms/service-appointments",
    summary: "Book a service visit, assign a bay + technician, then start work.",
    sections: [
      {
        heading: "What it is",
        body: [
          "An Appointment is a booking for a future service visit. It captures the vehicle, customer, requested time, and the planned bay + technician — before any work or parts are committed.",
        ],
      },
      {
        heading: "The HV rule",
        body: [
          "Tick “high-voltage work” for battery/motor jobs. Only HV-certified technicians and HV-equipped bays can then be assigned — the system blocks an unsafe pairing.",
        ],
      },
      {
        heading: "Start work",
        body: [
          "When the vehicle arrives, Start work converts the appointment into an open Job Card — carrying the vehicle, complaint, technician, bay and HV flag across. You then add parts/labour and Complete it as usual. The appointment is marked Converted and links to its job card.",
        ],
      },
    ],
  },
  {
    slug: "technicians",
    title: "Technicians",
    area: "Dealership",
    open: "/dms/technicians",
    summary: "Workshop technicians, including HV certification.",
    sections: [
      {
        heading: "What it is",
        body: [
          "The people who do the work. Each technician has their skills and an HV-certified flag. Only HV-certified technicians can be assigned to high-voltage appointments and job cards.",
        ],
      },
      {
        heading: "Note",
        body: [
          "Technicians referenced by appointments or job cards can't be deleted — mark them inactive instead, which hides them from new assignments while keeping history intact.",
        ],
      },
    ],
  },
  {
    slug: "service-bays",
    title: "Service Bays",
    area: "Dealership",
    open: "/dms/service-bays",
    summary: "Physical workshop bays, including HV bays.",
    sections: [
      {
        heading: "What it is",
        body: [
          "The physical stalls where vehicles are serviced. An HV bay is equipped for high-voltage work; standard bays are not. High-voltage appointments and job cards require an HV bay.",
        ],
      },
    ],
  },
  {
    slug: "warranties",
    title: "Warranties",
    area: "Dealership",
    open: "/dms/warranties",
    summary: "Component coverage registered for a vehicle.",
    sections: [
      {
        heading: "What it is",
        body: [
          "A Warranty is coverage for a vehicle component — Vehicle (bumper-to-bumper), Battery, Motor, Controller or Charger — each with its own terms.",
        ],
      },
      {
        heading: "Key fields",
        list: [
          "Start date & months — the coverage window.",
          "Km limit — an optional usage cap.",
          "Battery SoH threshold — for battery warranties, coverage applies if State of Health drops below this %.",
        ],
      },
    ],
  },
  {
    slug: "warranty-claims",
    title: "Warranty Claims",
    area: "Dealership",
    open: "/dms/warranty-claims",
    summary: "Claiming a warranty, from submission to OEM settlement.",
    sections: [
      {
        heading: "The flow",
        list: [
          "Draft → Submitted → Approved / Rejected → Settled.",
          "On submit, eligibility is checked automatically — coverage period, km limit, and for batteries whether SoH dropped below the threshold.",
        ],
      },
      {
        heading: "Eligibility",
        body: [
          "The claim shows an Eligible / Not eligible verdict with the reason — e.g. “battery SoH 72% is below the 80% threshold”. You can still submit, but the verdict guides the OEM decision.",
        ],
      },
    ],
  },
  {
    slug: "subsidy",
    title: "EV Subsidy & Incentives",
    area: "Dealership",
    open: "/dms/subsidy-claims",
    summary: "Government/OEM EV incentives claimed per vehicle sale.",
    sections: [
      {
        heading: "Schemes",
        body: [
          "A Subsidy Scheme is an incentive programme (e.g. FAME-II) that pays a fixed amount per qualifying vehicle.",
        ],
      },
      {
        heading: "Claims",
        list: [
          "Raised per vehicle sale, with the buyer's KYC document attached.",
          "KYC must be verified before you can submit.",
          "Flow: Draft → Submitted → Approved (an e-voucher is generated) → Disbursed.",
        ],
      },
    ],
  },
  // ---------------- Platform ----------------
  {
    slug: "notifications",
    title: "Notifications",
    area: "Platform",
    open: "/notifications",
    summary:
      "The bell that surfaces what needs attention — and the rules for when each one fires.",
    sections: [
      {
        heading: "What it is",
        body: [
          "The bell in the top bar collects everything across the platform that needs your attention — approvals waiting, low stock, goods received, and more. Click it and a panel slides in from the right with your latest notifications; “View all” opens the full list at /notifications.",
          "Each one has a colour dot by severity — red = action needed, amber = warning, green = done, blue = info — and links straight to the record it's about. Click to open it (it's marked read), or use “Mark all read”.",
        ],
      },
      {
        heading: "Who sees what (RBAC routing)",
        list: [
          "Admin sees every notification.",
          "Everyone else sees notifications for the modules they can access (a Stock user sees Stock alerts, a Buying user sees purchase approvals), plus any addressed to their role or to them personally, plus system-wide ones.",
          "So a low-stock alert reaches Stock + Admin; a PO-approval alert reaches Buying + Admin.",
        ],
      },
      {
        heading: "The rules — when each notification fires",
        list: [
          "Low stock (Stock · warning) — after a stock movement, an item sits at or below its Reorder Level (only when Reorder Level > 0). Raised once; it won't re-alert while the earlier one is still unread.",
          "Purchase order awaiting approval (Buying · action) — a PO is sent for approval.",
          "Purchase order approved (Buying · success) — a pending PO is approved and opened for fulfilment.",
          "Purchase order rejected (Buying · warning) — a pending PO is rejected (the reason is included).",
          "Goods received (Buying · success) — a Purchase Receipt is posted to stock.",
          "Stock entry awaiting approval (Stock · action) — a stock entry is sent for approval.",
          "Stock entry approved / rejected (Stock · success / warning) — a reviewer decides on a pending stock entry.",
          "Item request raised (Stock · action) — a new item request is created (including dealer / distributor requests).",
          "Stock reported damaged (Stock · warning) — stock is marked damaged / rejected and pulled out of sellable inventory.",
          "Damaged stock scrapped (Stock · info) — damaged stock is written off inventory for good.",
          "BOM awaiting approval (Manufacturing · action) — a bill of materials is submitted for approval.",
          "BOM approved & released (Manufacturing · success) — a pending BOM is approved and becomes the active version.",
          "CRM events (CRM · info) — e.g. a lead is routed or a booking is created.",
        ],
      },
      {
        heading: "How it connects",
        body: [
          "Notifications are raised by the business services themselves and are fire-and-forget — a notification never blocks or breaks the action it reports. More module triggers (Selling deliveries, warranty claims, service appointments, overdue payments) slot into the same system as they're wired up.",
        ],
      },
    ],
  },
  // ---------------- Platform ----------------
  {
    slug: "roles-access",
    title: "Roles & Access",
    area: "Platform",
    open: "/settings/roles",
    summary:
      "Who can do what — the roles, the maker-checker approval chains, and who signs off on whom.",
    sections: [
      {
        heading: "Two kinds of role (they're separate on purpose)",
        body: [
          "Every user has an Access role — what modules they can open and change. People who work in the CRM or at a dealer also get a CRM visibility tier — which CRM records they can see. The two are independent: two Sales people can share the same access role but see very different CRM records.",
        ],
      },
      {
        heading: "Access roles — who does what",
        list: [
          "Super Admin — full access and user management; the only role that approves & releases a BOM; can approve anything (owner override).",
          "Director — read-only oversight across every module, and the approver for all Stock-Trade documents (POs, sales orders, customers, suppliers, dispatch).",
          "Production — builds BOMs and work orders from existing stock. Drafts & submits a BOM but cannot approve it.",
          "Store / Inventory — opening stock, receipts, bins, damage/replacements; prepares deliveries.",
          "R&D — product design plus purchasing: creates suppliers and purchase orders.",
          "Sales — customers, sales orders and deliveries (the ERP sales desk).",
          "Finance / Accounts — invoices, payments and ledgers; signs off credit/discount/value exceptions; the only non-admin role that sees financial PII (bank / PAN) in full.",
          "CRM — owns the CRM: leads, follow-ups, test drives and customer records.",
          "Dealer Portal — external dealer login, scoped to their own dealership only.",
        ],
      },
      {
        heading: "CRM visibility tiers (the second axis)",
        list: [
          "CRM Manager / CRM Support (central) — every dealer and the unassigned queue.",
          "Regional Manager — only the dealers in their region.",
          "Dealer Owner / Manager — their own dealership.",
          "Sales Executive — only the leads assigned to them.",
        ],
      },
      {
        heading: "Maker-checker — who creates vs who approves",
        body: [
          "Stock-Trade documents follow a maker-checker chain: one person creates, a different person approves, and Finance signs off exceptions. The approver must be a DIFFERENT person than the creator (Admin is exempt).",
        ],
        list: [
          "Supplier — R&D creates → Director approves → Finance (Accounts) verifies & approves when bank details are present.",
          "Purchase Order — R&D creates → Director approves under ₹5,00,000 → Finance (Accounts) approves at/above ₹5,00,000.",
          "Customer — Sales creates → Director approves → Finance (Accounts) approves when a credit limit is set.",
          "Sales Order — Sales creates → Director approves → Finance (Accounts) approves a credit-over-limit or a discount above 10%.",
          "Delivery — the warehouse prepares the note → Director (or Admin) authorizes the actual dispatch → the dealer confirms receipt.",
          "Bill of Materials — Production / R&D draft & submit → Super Admin approves & releases.",
        ],
      },
      {
        heading: "How it's enforced",
        body: [
          "Approval rights are checked on the server (a wrong role gets a 403), not just by hiding buttons — so a direct API call can't bypass them. Because approving is treated as a manager action separate from module write-access, the read-only Director can approve and reject without being able to create or edit the underlying documents. The maker sees an “Awaiting Director / Finance approval” note instead of the approve button.",
        ],
      },
      {
        heading: "Where to manage it",
        body: [
          "Assign a person's Access role (and CRM tier, if relevant) when you create or edit a user under Settings → Users. The per-module access for each role is editable in Settings → Role Access; changes take effect on the user's next login.",
        ],
      },
    ],
  },
];

export function getDoc(slug: string) {
  return DOCS.find((d) => d.slug === slug) ?? null;
}

// Doc areas hidden from the Docs listing. Accounts is now shown (Finance docs
// document who posts invoices & payments). Add an area here to hide it again.
const HIDDEN_DOC_AREAS = new Set<string>();

export function docsByArea() {
  return AREAS.filter((area) => !HIDDEN_DOC_AREAS.has(area)).map((area) => ({
    area,
    docs: DOCS.filter((d) => d.area === area),
  }));
}
