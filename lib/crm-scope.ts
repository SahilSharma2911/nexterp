import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { HttpError } from "@/lib/api-server";
import {
  buildScope,
  canConfigure,
  customerWhere,
  dealerRecordWhere,
  followUpWhere,
  leadWhere,
  type CrmScope,
} from "@/lib/crm-access";

// Server side of CRM record-level access. Every /api/crm route resolves the
// caller's scope here and passes it to the service, which filters reads and
// checks the target record before any write.

export async function getCrmScope(): Promise<CrmScope> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "Please sign in.");
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      id: true,
      name: true,
      role: true,
      disabled: true,
      crmRole: true,
      dealerId: true,
      regionId: true,
      dealer: { select: { disabled: true, partyType: true } },
    },
  });
  // Checked live, so disabling a user / dealer takes effect immediately.
  if (!user || user.disabled) throw new HttpError(403, "Your account is disabled.");
  if (user.dealer?.disabled) throw new HttpError(403, "This dealership is inactive.");

  // Region / sales-manager scoped dealers (a regional manager also owns the
  // dealers they're set as sales manager for — see managedDealerIds).
  const regionDealerIds = await managedDealerIds(user);

  // A distributor login sees its own dealership plus all the dealers it owns.
  let childDealerIds: string[] = [];
  if (user.dealer?.partyType === "DISTRIBUTOR" && user.dealerId) {
    const kids = await prisma.dealer.findMany({
      where: { parentDistributorId: user.dealerId },
      select: { id: true },
    });
    childDealerIds = kids.map((d) => d.id);
  }
  return buildScope(user, regionDealerIds, childDealerIds);
}

export function requireCentral(s: CrmScope) {
  if (!canConfigure(s))
    throw new HttpError(403, "Only the Sika central CRM team can change this.");
}

const notFound = (what: string) => new HttpError(404, `${what} not found`);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A malformed id can't exist — answer 404 rather than leak a database error. */
function ensureId(id: string, what: string) {
  if (!UUID.test(id)) throw notFound(what);
}

// Each assert loads the record only through the scope filter, so a record from
// another dealership looks exactly like one that doesn't exist (no IDOR).
export async function assertLead(s: CrmScope, id: string) {
  ensureId(id, "Lead");
  const r = await prisma.lead.findFirst({
    where: { id, ...leadWhere(s) },
    select: { id: true, dealerId: true, salespersonId: true, status: true, customerId: true },
  });
  if (!r) throw notFound("Lead");
  return r;
}

export async function assertCustomer(s: CrmScope, id: string) {
  ensureId(id, "Customer");
  const r = await prisma.crmCustomer.findFirst({
    where: { id, ...customerWhere(s) },
    select: { id: true },
  });
  if (!r) throw notFound("Customer");
  return r;
}

export async function assertTestDrive(s: CrmScope, id: string) {
  ensureId(id, "Test drive");
  const r = await prisma.testDrive.findFirst({
    where: { id, ...dealerRecordWhere(s) },
    select: { id: true, leadId: true, status: true },
  });
  if (!r) throw notFound("Test drive");
  return r;
}

export async function assertQuotation(s: CrmScope, id: string) {
  ensureId(id, "Quotation");
  const r = await prisma.quotation.findFirst({
    where: { id, ...dealerRecordWhere(s) },
    select: { id: true, status: true, leadId: true },
  });
  if (!r) throw notFound("Quotation");
  return r;
}

export async function assertBooking(s: CrmScope, id: string) {
  ensureId(id, "Booking");
  const r = await prisma.booking.findFirst({
    where: { id, ...dealerRecordWhere(s) },
    select: { id: true, status: true, leadId: true, dealerId: true, model: true },
  });
  if (!r) throw notFound("Booking");
  return r;
}

export async function assertFollowUp(s: CrmScope, id: string) {
  ensureId(id, "Follow-up");
  const r = await prisma.followUp.findFirst({
    where: { id, ...followUpWhere(s) },
    select: { id: true, status: true },
  });
  if (!r) throw notFound("Follow-up");
  return r;
}

/**
 * Dealers a central sales manager (CRM role REGIONAL_MANAGER) looks after:
 * those in their region plus every dealer / distributor assigned to them.
 * Empty for anyone else.
 */
export async function managedDealerIds(user: { id: string; crmRole: string | null; regionId: string | null }): Promise<string[]> {
  if (user.crmRole !== "REGIONAL_MANAGER") return [];
  // Only the dealers Seeka central has put this sales manager on (Dealer
  // Performance → Sales manager). A region on the login no longer adds dealers.
  const ds = await prisma.dealer.findMany({ where: { salesManagerId: user.id }, select: { id: true } });
  return ds.map((d) => d.id);
}
