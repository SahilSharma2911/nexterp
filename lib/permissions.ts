// Simple role-per-user access model. Pure (edge-safe) — no imports.
//
// Roles map to the per-module matrix (editable at /settings/roles). The Seeka
// team's org roles are modelled directly: PRODUCTION (builds BoMs/work orders
// from existing stock), STORE (inventory/stores), DIRECTOR (read-only oversight)
// and RND (product design + purchasing). ADMIN/super-admin still approves &
// releases BoMs. The defaults below seed the matrix; admins can fine-tune.

export type Role =
  | "ADMIN"
  | "STOCK"
  | "BUYING"
  | "SELLING"
  | "ACCOUNTS"
  | "PRODUCTION"
  | "STORE"
  | "DIRECTOR"
  | "RND"
  | "CRM"
  | "VIEWER"
  | "DEALER";
export type Area =
  | "stock"
  | "manufacturing"
  | "buying"
  | "selling"
  | "accounts"
  | "dms"
  | "crm"
  | "portal";

// Every enum value — kept for validation and so existing logins on a legacy
// role keep working. ROLES (below) is the trimmed set actually offered in the
// UI; STOCK/BUYING/VIEWER are legacy (superseded by the Seeka org roles) and
// hidden from the dropdown + matrix, but still valid if already assigned.
export const ROLE_VALUES = [
  "ADMIN",
  "STOCK",
  "BUYING",
  "SELLING",
  "ACCOUNTS",
  "PRODUCTION",
  "STORE",
  "DIRECTOR",
  "RND",
  "CRM",
  "VIEWER",
  "DEALER",
] as const;

// Assignable/visible roles — exactly the Seeka org roles (+ super-admin and the
// external dealer login). STOCK→Production+Store, VIEWER→Director, BUYING→R&D
// are intentionally omitted (legacy, still in ROLE_VALUES for existing users).
export const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "ADMIN", label: "Super Admin", hint: "Full access + user management; approves & releases BoMs" },
  { value: "DIRECTOR", label: "Director", hint: "Oversight — read-only across all modules" },
  { value: "PRODUCTION", label: "Production", hint: "Manufacturing & BoMs — builds from existing stock (can't approve)" },
  { value: "STORE", label: "Store / Inventory", hint: "Stock, receipts, damage & replacements" },
  { value: "RND", label: "R&D", hint: "Product design + purchasing" },
  { value: "SELLING", label: "Sales", hint: "Sales orders, customers & delivery" },
  { value: "ACCOUNTS", label: "Finance / Accounts", hint: "Payments, invoices, ledgers & financial data" },
  { value: "CRM", label: "CRM", hint: "Owns the CRM — leads, follow-ups, test drives & customers" },
  { value: "DEALER", label: "Dealer Portal", hint: "External dealer login — sees only their own dealership" },
];

// Areas a role can WRITE (create / edit / submit / cancel / delete).
const WRITE: Record<Role, Area[] | "all"> = {
  ADMIN: "all",
  STOCK: ["stock", "manufacturing"],
  BUYING: ["buying"],
  SELLING: ["selling"], // ERP sales — orders/delivery; CRM owned by the CRM role
  ACCOUNTS: ["accounts"],
  PRODUCTION: ["manufacturing"], // builds BoMs/work orders; ADMIN approves/releases
  STORE: ["stock"], // inventory: opening stock, receipts, damage, replacements
  DIRECTOR: [], // oversight — read-only everywhere
  RND: ["manufacturing", "buying"], // designs products + raises purchases
  CRM: ["crm"], // owns the CRM: leads, follow-ups, test drives, customers
  VIEWER: [],
  DEALER: [], // portal is read-only in v1
};

// Areas shown in the sidebar for a role (everyone also gets Dashboard + Docs).
const NAV: Record<Role, Area[] | "all"> = {
  ADMIN: "all",
  VIEWER: "all",
  STOCK: ["stock", "manufacturing"],
  BUYING: ["buying", "stock"],
  SELLING: ["selling", "stock"],
  ACCOUNTS: ["accounts", "buying", "selling"],
  PRODUCTION: ["manufacturing", "stock"], // picks existing stock items into BoMs
  STORE: ["stock", "manufacturing", "buying", "dms"], // issues against WOs, receives POs
  DIRECTOR: ["stock", "manufacturing", "buying", "selling", "accounts", "dms", "crm"],
  RND: ["manufacturing", "buying", "stock"],
  CRM: ["crm", "dms"], // CRM + dealer/vehicle context it works against
  DEALER: ["portal"], // confined to their own portal — see proxy.ts
};

export const AREA_VALUES: Area[] = [
  "stock",
  "manufacturing",
  "buying",
  "selling",
  "accounts",
  "dms",
  "crm",
  "portal",
];

// ---------------------------------------------------------------------------
// Feature-level access — a refinement *within* an area. An area still gates the
// whole module (a role either sees Stock or it doesn't); features sub-divide it
// so a role with secondary access (e.g. Production, which needs Stock only to
// request materials) sees just the relevant parts, not the ledger/reconcile/
// operations screens. Areas with no features behave exactly as before.
// Namespaced "<area>:<key>".
// ---------------------------------------------------------------------------
export type Feature =
  | "stock:masters"
  | "stock:distribution"
  | "stock:operations"
  | "stock:control"
  | "dms:catalog"
  | "dms:stock"
  | "dms:service"
  | "dms:aftersales";

export const FEATURES: { key: Feature; area: Area; label: string; hint: string }[] = [
  { key: "stock:masters", area: "stock", label: "Items & Warehouses", hint: "Central items, products, warehouses, batches & serials" },
  { key: "stock:distribution", area: "stock", label: "Distribution", hint: "Material requests, allocations & returns" },
  { key: "stock:operations", area: "stock", label: "Stock Operations", hint: "Stock entry & reconciliation — adjusts balances" },
  { key: "stock:control", area: "stock", label: "Control & Reports", hint: "Ledger, balance, ageing, low-stock, rejections" },
  { key: "dms:catalog", area: "dms", label: "Vehicles & Dealers", hint: "Vehicles, dealers & parts catalog" },
  { key: "dms:stock", area: "dms", label: "Dealer Stock", hint: "Stock allocated out to dealers" },
  { key: "dms:service", area: "dms", label: "Service & Workshop", hint: "Appointments, job cards, technicians, bays" },
  { key: "dms:aftersales", area: "dms", label: "Aftersales", hint: "Warranties, claims, recalls & subsidies" },
];

export const FEATURE_VALUES = FEATURES.map((f) => f.key) as Feature[];
const FEATURE_AREA = Object.fromEntries(
  FEATURES.map((f) => [f.key, f.area]),
) as Record<Feature, Area>;

export function featureArea(f: Feature): Area {
  return FEATURE_AREA[f];
}
export function featuresForArea(area: Area): Feature[] {
  return FEATURES.filter((f) => f.area === area).map((f) => f.key);
}
export const areaHasFeatures = (area: Area): boolean =>
  FEATURES.some((f) => f.area === area);

// Which features each role sees by default. "all" = every feature of any area it
// can nav. An explicit list restricts ONLY the areas it mentions (features in
// any other feature-area stay fully granted), so naming Stock features never
// accidentally hides a role's home module when more areas get features later.
const NAV_FEATURES: Record<Role, Feature[] | "all"> = {
  ADMIN: "all",
  DIRECTOR: "all", // oversight sees everything
  VIEWER: "all",
  STOCK: "all", // legacy stock role
  ACCOUNTS: "all",
  DEALER: "all",
  // An explicit list restricts ONLY the areas it names; a role's other
  // feature-areas (e.g. Store's home Stock module) stay fully granted.
  // Secondary Stock access — curated to what each role actually needs:
  PRODUCTION: ["stock:masters", "stock:distribution"], // reference items + request/return
  RND: ["stock:masters", "stock:distribution", "stock:control"], // design + availability
  BUYING: ["stock:masters", "stock:control"], // what to buy + stock levels
  SELLING: ["stock:masters", "stock:control"], // what's on hand to sell
  // Store owns Stock (all its features, unnamed) but only touches the dealer
  // catalog + dealer-stock in DMS — not service/aftersales.
  STORE: ["dms:catalog", "dms:stock"],
  // CRM works against the vehicle/dealer catalog only — not dealer stock,
  // the workshop, or aftersales/warranty.
  CRM: ["dms:catalog"],
};

export function defaultNavFeatures(role: Role): Feature[] {
  const spec = NAV_FEATURES[role];
  const explicitAreas =
    spec === "all" ? new Set<Area>() : new Set(spec.map(featureArea));
  const out: Feature[] = [];
  for (const area of AREA_VALUES) {
    if (!areaHasFeatures(area) || !canSeeNav(role, area)) continue;
    const feats = featuresForArea(area);
    if (spec !== "all" && explicitAreas.has(area)) {
      for (const k of feats) if (spec.includes(k)) out.push(k);
    } else {
      out.push(...feats);
    }
  }
  return out;
}

// Built-in defaults, expanded to concrete area lists. Used to seed the editable
// matrix and as a fallback when a role/area has no stored row (or an old
// session token without embedded perms).
export function defaultWriteAreas(role: Role): Area[] {
  const w = WRITE[role];
  return w === "all" ? [...AREA_VALUES] : w;
}
export function defaultNavAreas(role: Role): Area[] {
  const n = NAV[role];
  return n === "all" ? [...AREA_VALUES] : n;
}

export function canWrite(role: Role, area: Area): boolean {
  const w = WRITE[role];
  return w === "all" || w.includes(area);
}

export function canSeeNav(role: Role, area: Area): boolean {
  const n = NAV[role];
  return n === "all" || n.includes(area);
}

// Session-aware checks. Permissions are embedded in the session at login
// (session.w / session.n); if absent (older token), fall back to role defaults.
// ADMIN is always full access.
type SessionLike = {
  role: Role;
  w?: Area[];
  n?: Area[];
  a?: Area[];
  f?: Feature[];
};

export function sessionCanWrite(s: SessionLike, area: Area): boolean {
  if (s.role === "ADMIN") return true;
  return (s.w ?? defaultWriteAreas(s.role)).includes(area);
}

export function sessionCanNav(s: SessionLike, area: Area): boolean {
  if (s.role === "ADMIN") return true;
  return (s.n ?? defaultNavAreas(s.role)).includes(area);
}

// Finer than sessionCanNav: can the session see this feature within its area.
// The area must be navigable first; then the embedded feature grants (or role
// defaults for an older token) decide.
export function sessionCanNavFeature(s: SessionLike, feature: Feature): boolean {
  if (s.role === "ADMIN") return true;
  if (!sessionCanNav(s, featureArea(feature))) return false;
  return (s.f ?? defaultNavFeatures(s.role)).includes(feature);
}

export const isAdmin = (role: Role) => role === "ADMIN";

// Maker-checker: approving a document is a manager action, not a general write.
// These roles may approve (the specific route refines further, e.g. Finance is
// required for a high-value PO). Lets the read-only Director act as the checker
// without granting it blanket write access to the module.
export const APPROVER_ROLES: Role[] = ["ADMIN", "DIRECTOR", "ACCOUNTS"];
export const canApprove = (role: Role) => APPROVER_ROLES.includes(role);

// Default areas each role may APPROVE in (maker-checker). Mirrors the historical
// per-doc gates: Management (ADMIN) + Oversight (DIRECTOR) approve everywhere;
// Finance (ACCOUNTS) approves the money-adjacent areas. These are only the
// defaults — the Role Access matrix can override per (role, area).
const APPROVE: Record<Role, Area[] | "all"> = {
  ADMIN: "all",
  DIRECTOR: "all", // the universal checker (read-only, but signs off)
  ACCOUNTS: ["stock", "buying", "selling", "accounts"],
  STOCK: [],
  BUYING: [],
  SELLING: [],
  PRODUCTION: [],
  STORE: [],
  RND: [],
  CRM: [],
  VIEWER: [],
  DEALER: [],
};

export function defaultApproveAreas(role: Role): Area[] {
  const a = APPROVE[role];
  return a === "all" ? [...AREA_VALUES] : a;
}

// Which module each approvable document belongs to — the area whose approve
// permission gates it.
export const DOC_AREA: Record<ApprovalDoc, Area> = {
  bom: "manufacturing",
  purchaseOrder: "buying",
  salesOrder: "selling",
  stockEntry: "stock",
  itemRequest: "stock",
};

export function sessionCanApprove(s: SessionLike, area: Area): boolean {
  if (s.role === "ADMIN") return true;
  return (s.a ?? defaultApproveAreas(s.role)).includes(area);
}

// Who reviews/approves each submittable document (maker-checker), so the toast
// and the UI can name the responsible reviewer consistently. The Director is the
// checker across stock-trade; Finance is additionally required above the PO
// value limit; a BoM is released by the Super Admin or a Director.
export type ApprovalDoc =
  | "bom"
  | "purchaseOrder"
  | "salesOrder"
  | "stockEntry"
  | "itemRequest";

export const APPROVER_LABELS: Record<ApprovalDoc, string> = {
  bom: "Super Admin or Director",
  purchaseOrder: "Director (Finance above the approval limit)",
  salesOrder: "Director",
  stockEntry: "Director",
  itemRequest: "Director",
};

// Document-approval endpoints that are gated by approver ROLE (above) instead of
// the module write-gate — so the Director (read-only) can still approve.
// Purchase Receipt (goods-inward) is writable by Buying OR Stock roles — the
// warehouse (Store) receives goods even though it isn't a Buying writer.
export function isReceiptPath(path: string): boolean {
  return path.startsWith("/api/purchase-receipts");
}

export function isApprovalPath(path: string): boolean {
  return (
    /^\/api\/(purchase-orders|sales-orders|customers|suppliers|boms|item-requests)\/[^/]+\/(approve|reject)$/.test(
      path,
    ) || /^\/api\/delivery-notes\/[^/]+\/dispatch$/.test(path)
  );
}

// Admin-only sections (user management). Fully gated — non-admins can neither
// read nor write here.
export function isAdminOnlyPath(path: string): boolean {
  return (
    path.startsWith("/settings") ||
    path.startsWith("/api/users") ||
    path.startsWith("/api/roles")
  );
}

// Map a request path to its area (for write-gating). null = no area gate.
export function areaForPath(path: string): Area | null {
  // Deep dashboards are gated on their module area ("/" Overview stays open).
  if (path.startsWith("/dashboards/inventory")) return "stock";
  if (path.startsWith("/dashboards/manufacturing")) return "manufacturing";
  if (path.startsWith("/dashboards/vehicles")) return "dms";
  if (path.startsWith("/dashboards/network")) return "dms";

  if (path.startsWith("/stock")) return "stock";
  if (path.startsWith("/manufacturing")) return "manufacturing";
  if (path.startsWith("/buying")) return "buying";
  if (path.startsWith("/selling")) return "selling";
  if (path.startsWith("/accounts")) return "accounts";
  if (path.startsWith("/dms")) return "dms";
  if (path.startsWith("/crm") || path.startsWith("/api/crm")) return "crm";
  if (path.startsWith("/portal") || path.startsWith("/api/portal")) return "portal";

  const apiMap: [string, Area][] = [
    // Manufacturing allocations (must precede "/api/allocation" (dealer,
    // singular), which this plural path would otherwise match). A production
    // team may REQUEST materials (manufacturing); only Stock/Admin may ALLOCATE.
    ["/api/allocations/requisitions", "manufacturing"],
    ["/api/allocations/requests", "manufacturing"],
    ["/api/allocations/returns", "manufacturing"],
    ["/api/allocations/overview", "manufacturing"],
    ["/api/allocations", "stock"],
    ["/api/vehicles", "dms"],
    ["/api/dealers", "dms"],
    ["/api/allocation", "dms"],
    ["/api/technicians", "dms"],
    ["/api/service-bays", "dms"],
    ["/api/service-appointments", "dms"],
    ["/api/job-cards", "dms"],
    ["/api/warranties", "dms"],
    ["/api/warranty-claims", "dms"],
    ["/api/subsidy-schemes", "dms"],
    ["/api/subsidy-claims", "dms"],
    ["/api/items", "stock"],
    ["/api/warehouses", "stock"],
    ["/api/stock-entries", "stock"],
    ["/api/stock-reconciliations", "stock"],
    ["/api/item-requests", "stock"],
    ["/api/boms", "manufacturing"],
    ["/api/work-orders", "manufacturing"],
    ["/api/material-planning", "manufacturing"],
    ["/api/suppliers", "buying"],
    ["/api/purchase-orders", "buying"],
    ["/api/purchase-receipts", "buying"],
    ["/api/purchase-requisitions", "buying"],
    ["/api/customers", "selling"],
    ["/api/sales-orders", "selling"],
    ["/api/delivery-notes", "selling"],
    ["/api/outbox", "accounts"],
    ["/api/audit-log", "accounts"],
    ["/api/accounts", "accounts"],
    ["/api/sales-invoices", "accounts"],
    ["/api/purchase-invoices", "accounts"],
    ["/api/payment-entries", "accounts"],
  ];
  for (const [prefix, area] of apiMap) if (path.startsWith(prefix)) return area;
  return null;
}

// Map a request path to its Stock feature (for the finer nav/read-gate). null =
// not a feature-gated path (falls back to the area gate). Pages are gated on
// read; API mutations fall through to the area write-gate, so only page
// visibility is refined here (reference GETs stay open, like the area model).
export function featureForPath(path: string): Feature | null {
  // --- Stock module pages ---
  if (path.startsWith("/stock/item-requests") || path.startsWith("/stock/allocation"))
    return "stock:distribution";
  if (path.startsWith("/stock/stock-entry") || path.startsWith("/stock/reconciliation"))
    return "stock:operations";
  if (
    path.startsWith("/stock/ledger") ||
    path.startsWith("/stock/balance") ||
    path.startsWith("/stock/ageing") ||
    path.startsWith("/stock/low-stock") ||
    path.startsWith("/stock/rejections") ||
    path.startsWith("/stock/locations")
  )
    return "stock:control";
  if (
    path.startsWith("/stock/items") ||
    path.startsWith("/stock/products") ||
    path.startsWith("/stock/product-items") ||
    path.startsWith("/stock/warehouses") ||
    path.startsWith("/stock/batches") ||
    path.startsWith("/stock/serials") ||
    path.startsWith("/stock/bins") ||
    path.startsWith("/stock/racks")
  )
    return "stock:masters";

  // --- Dealership (DMS) module pages ---
  if (path.startsWith("/dms/dealer-stock")) return "dms:stock";
  if (
    path.startsWith("/dms/vehicles") ||
    path.startsWith("/dms/dealers") ||
    path.startsWith("/dms/parts")
  )
    return "dms:catalog";
  if (
    path.startsWith("/dms/service-appointments") ||
    path.startsWith("/dms/job-cards") ||
    path.startsWith("/dms/technicians") ||
    path.startsWith("/dms/service-bays")
  )
    return "dms:service";
  if (
    path.startsWith("/dms/warranties") ||
    path.startsWith("/dms/warranty-claims") ||
    path.startsWith("/dms/recalls") ||
    path.startsWith("/dms/subsidy-schemes") ||
    path.startsWith("/dms/subsidy-claims")
  )
    return "dms:aftersales";
  return null;
}
