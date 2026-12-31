// CRM record-level access (PRD §3.3) — pure rules, no DB, unit-tested.
//
//   central  → Seeka central team: every dealer, the unassigned queue, config
//   region   → Seeka sales manager: ONLY the dealers central assigned to them
//              (Dealer.salesManagerId) — no unassigned queue, no other dealers,
//              no network-wide numbers, no configuration
//   dealer   → dealer owner / manager / sales manager: their own dealership
//   sales    → sales executive: only leads assigned to them at their dealer

export const CRM_ROLES = [
  "CENTRAL_ADMIN",
  "CRM_SUPPORT",
  "REGIONAL_MANAGER",
  "DEALER_OWNER",
  "DEALER_MANAGER",
  "SALES_MANAGER",
  "SALES_EXECUTIVE",
] as const;
export type CrmRole = (typeof CRM_ROLES)[number];

export const CRM_ROLE_LABELS: Record<CrmRole, string> = {
  CENTRAL_ADMIN: "Central CRM Admin",
  CRM_SUPPORT: "CRM Support Executive",
  REGIONAL_MANAGER: "Seeka Sales Manager",
  DEALER_OWNER: "Dealer Owner",
  DEALER_MANAGER: "Dealer Manager",
  SALES_MANAGER: "Dealer Sales Manager",
  SALES_EXECUTIVE: "Sales Executive",
};

export type CrmLevel = "central" | "region" | "dealer" | "sales";

export type CrmScope = {
  userId: string;
  userName: string;
  level: CrmLevel;
  crmRole: CrmRole | null;
  /** Dealers this user may see; null = all (central). */
  dealerIds: string[] | null;
  dealerId: string | null;
  regionId: string | null;
};

export type AccessUser = {
  id: string;
  name: string;
  role: string; // login role (ADMIN / SELLING / DEALER …)
  crmRole: string | null;
  dealerId: string | null;
  regionId: string | null;
};

/** Which access level a user gets. An explicit CRM role wins over the login role. */
export function resolveLevel(u: AccessUser): CrmLevel {
  switch (u.crmRole) {
    case "CENTRAL_ADMIN":
    case "CRM_SUPPORT":
      return "central";
    case "REGIONAL_MANAGER":
      return "region";
    case "DEALER_OWNER":
    case "DEALER_MANAGER":
    case "SALES_MANAGER":
      return "dealer";
    case "SALES_EXECUTIVE":
      return "sales";
  }
  // No CRM role: dealer-portal logins work their own dealership; internal
  // staff who can open CRM are the central team.
  return u.role === "DEALER" ? "dealer" : "central";
}

export function buildScope(
  u: AccessUser,
  regionDealerIds: string[] = [],
  // Dealers under a distributor login — the distributor sees its own dealership
  // plus every dealer it owns.
  childDealerIds: string[] = [],
): CrmScope {
  const level = resolveLevel(u);
  const crmRole = (CRM_ROLES as readonly string[]).includes(u.crmRole ?? "")
    ? (u.crmRole as CrmRole)
    : null;
  let dealerIds: string[] | null;
  if (level === "central") dealerIds = null;
  else if (level === "region") dealerIds = regionDealerIds;
  else if (u.dealerId)
    dealerIds = [...new Set([u.dealerId, ...childDealerIds])];
  else dealerIds = []; // no dealer → sees nothing
  return {
    userId: u.id,
    userName: u.name,
    level,
    crmRole,
    dealerIds,
    dealerId: u.dealerId,
    regionId: u.regionId,
  };
}

// ── capabilities ────────────────────────────────────────────────────────────
/** Routing, regions, PIN codes, targets, price master, API keys. */
export const canConfigure = (s: CrmScope) => s.level === "central";
/** Choose / change the dealer a lead belongs to. */
export const canAssignDealer = (s: CrmScope) => s.level === "central" || s.level === "region";
/** Hand a lead to a salesperson inside the dealership (anyone above a sales exec). */
export const canAssignSalesperson = (s: CrmScope) => s.level !== "sales";
/** Accept / reject a lead routed to the dealership. */
export const canRespondToAssignment = (s: CrmScope) => s.level === "dealer" || s.level === "central";
/** Approve a quotation discount above the price-master limit. */
export const canApproveDiscount = (s: CrmScope) =>
  s.level === "central" ||
  s.level === "region" ||
  s.crmRole === "DEALER_OWNER" ||
  s.crmRole === "DEALER_MANAGER";

// ── where-builders (Prisma-shaped plain objects) ────────────────────────────
type Where = Record<string, unknown>;

/** Leads the user may see. */
export function leadWhere(s: CrmScope): Where {
  if (s.dealerIds === null) return {};
  if (s.level === "sales")
    return s.dealerId
      ? { dealerId: s.dealerId, salespersonId: s.userId }
      : { dealerId: { in: [] } };
  // A Seeka sales manager sees only their own dealers' leads — the unassigned
  // queue (no dealer found) is worked by the central team alone.
  return { dealerId: { in: s.dealerIds } };
}

/** Customers with at least one visible lead (central sees every customer). */
export function customerWhere(s: CrmScope): Where {
  if (s.dealerIds === null) return {};
  return { leads: { some: leadWhere(s) } };
}

/**
 * Complaints: the dealership's own tickets, or one assigned to me. A ticket
 * central or another dealership handles stays theirs, even when the customer
 * is shared. A sales exec sees tickets assigned to them, or their dealership's
 * tickets about customers of their own leads.
 */
export function complaintWhere(s: CrmScope): Where {
  if (s.dealerIds === null) return {};
  if (s.level === "sales")
    return { OR: [{ assignedToId: s.userId }, { dealerId: { in: s.dealerIds }, customer: customerWhere(s) }] };
  return { OR: [{ dealerId: { in: s.dealerIds } }, { assignedToId: s.userId }] };
}

/** Test drives / quotations / bookings: own dealer, or tied to a visible lead. */
export function dealerRecordWhere(s: CrmScope): Where {
  if (s.dealerIds === null) return {};
  if (s.level === "sales") return { lead: leadWhere(s) };
  return { OR: [{ dealerId: { in: s.dealerIds } }, { lead: leadWhere(s) }] };
}

/** Follow-ups hang off a lead. */
export function followUpWhere(s: CrmScope): Where {
  if (s.dealerIds === null) return {};
  return { lead: leadWhere(s) };
}

/** May this user see a record owned by `dealerId` (and worked by `salespersonId`)? */
export function canSeeDealerRecord(
  s: CrmScope,
  dealerId: string | null,
  salespersonId?: string | null,
): boolean {
  if (s.dealerIds === null) return true;
  if (!dealerId || !s.dealerIds.includes(dealerId)) return false;
  if (s.level === "sales") return salespersonId === s.userId;
  return true;
}
