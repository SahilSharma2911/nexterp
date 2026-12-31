import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { captureLead } from "@/lib/services/crm-leads";
import { vehicleModels } from "@/lib/services/crm-models";
import { ensureCustomer } from "@/lib/services/crm-conversion";
import { normalizeMobile } from "@/lib/crm-rules";
import { headerKey, parseCsv } from "@/lib/csv";
import { customerWhere, type CrmScope } from "@/lib/crm-access";

// Customers added straight to the CRM — trusted / walk-in buyers who come ready
// to purchase, one at a time or from a CSV. They skip the lead pipeline, but the
// booking → delivery → warranty flow (and what a dealership can see) runs on a
// lead, so each one gets a "Direct purchase" lead already with the buying
// dealership, hot and accepted — staff go straight to the quotation / booking.
// Contact details are required up front (needed for delivery and warranty).

export const DIRECT_SOURCE = "Direct purchase";

export const directCustomerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  mobile: z.string().trim().refine((v) => normalizeMobile(v).length === 10, "Enter a valid 10-digit mobile number"),
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email").max(160),
  pinCode: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit PIN code"),
  altMobile: z.string().trim().optional().nullable()
    .refine((v) => !v || normalizeMobile(v).length === 10, "Alternate mobile must be 10 digits"),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  interestedModel: z.string().trim().max(80).optional().nullable(),
  consent: z.boolean().optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  /** Central / regional users: the dealership the customer buys from. */
  dealerId: z.string().uuid().optional().nullable(),
});
export type DirectCustomerValues = z.infer<typeof directCustomerSchema>;

/** The dealership a directly added customer buys from: a dealer user's own; central / region must pick one they cover. */
async function buyingDealer(s: CrmScope, dealerId: string | null | undefined) {
  if (s.level === "dealer" || s.level === "sales") {
    if (!s.dealerId) throw new HttpError(403, "Your login isn't linked to a dealership.");
    return s.dealerId;
  }
  if (!dealerId) throw new HttpError(422, "Pick the dealership the customer is buying from.");
  if (s.dealerIds !== null && !s.dealerIds.includes(dealerId)) throw new HttpError(403, "That dealership isn't in your area.");
  const d = await prisma.dealer.findUnique({ where: { id: dealerId }, select: { id: true, disabled: true, name: true } });
  if (!d) throw new HttpError(422, "That dealership doesn't exist.");
  if (d.disabled) throw new HttpError(422, `${d.name} is inactive.`);
  return d.id;
}

/**
 * An existing customer with this mobile (as main or alternate number), if any.
 * Another dealership's customer keeps its name and code hidden.
 */
async function existingByMobile(s: CrmScope, mobiles: string[]) {
  const ms = [...new Set(mobiles.map(normalizeMobile).filter((m) => m.length === 10))];
  if (!ms.length) return [];
  const rows = await prisma.crmCustomer.findMany({
    where: { OR: [{ mobile: { in: ms } }, { altMobile: { in: ms } }] },
    select: { id: true, code: true, name: true, mobile: true, altMobile: true },
  });
  type Found = (typeof rows)[number] & { hidden?: true };
  if (s.dealerIds === null || !rows.length) return rows as Found[];
  const mine = new Set(
    (await prisma.crmCustomer.findMany({ where: { AND: [{ id: { in: rows.map((r) => r.id) } }, customerWhere(s)] }, select: { id: true } })).map((r) => r.id),
  );
  return rows.map((r): Found => (mine.has(r.id) ? r : { ...r, code: "", name: "", hidden: true }));
}
const dupText = (d: { name: string; code: string; hidden?: true }) =>
  d.hidden ? "this mobile is already registered with Seeka — ask the central team" : `${d.name} (${d.code})`;

export async function createDirectCustomer(s: CrmScope, raw: DirectCustomerValues) {
  const v = directCustomerSchema.parse(raw);
  const dealerId = await buyingDealer(s, v.dealerId);
  const [dup] = await existingByMobile(s, [v.mobile, ...(v.altMobile ? [v.altMobile] : [])]);
  if (dup)
    throw new HttpError(409, dup.hidden
      ? `Already a customer: ${dupText(dup)}.`
      : `Already a customer: ${dupText(dup)}. Open them from Customers instead of adding again.`);

  const r = await captureLead(
    {
      name: v.name, mobile: v.mobile, altMobile: v.altMobile || null, email: v.email, pinCode: v.pinCode,
      city: v.city || null, state: v.state || null, interestedModel: v.interestedModel || null,
      consent: !!v.consent, source: DIRECT_SOURCE, priority: "HIGH", message: v.notes || null,
    },
    // Dealer staff capture for their own dealership; central places it with the buying dealership.
    { scope: s.level === "dealer" || s.level === "sales" ? s : null, createdBy: s.userName, ownerDealerId: dealerId, channel: "MANUAL" },
  );
  const lead = await prisma.lead.update({
    where: { id: r.id },
    data: {
      temperature: "HOT",
      status: "INTERESTED",
      // Credit goes to whoever brought them in: central's own add stays Seeka's.
      ...(s.level === "central" || s.level === "region" ? { origin: "CENTRAL" } : {}),
    },
    select: { customerId: true, customer: { select: { code: true } } },
  });
  if (v.address) await prisma.crmCustomer.update({ where: { id: lead.customerId }, data: { address: v.address } });
  await ensureCustomer(lead.customerId, s.userName, r.id); // a direct buyer is a customer from the start
  await recordAudit(prisma, {
    entity: "CrmCustomer", entityId: lead.customerId, entityLabel: lead.customer.code, action: "ADDED_DIRECTLY",
    actor: s.userName, detail: { dealerId, lead: r.name },
  });
  return { customerId: lead.customerId, code: lead.customer.code, leadId: r.id, lead: r.name, dealer: r.dealer };
}

// ── CSV import ───────────────────────────────────────────────────────────────
export const IMPORT_MAX_ROWS = 500;

/** Header aliases → field. Keys are headerKey()-normalised. */
const COLUMNS: Record<string, keyof DirectCustomerValues | "dealerCode"> = {
  name: "name", fullname: "name", customername: "name", customer: "name",
  mobile: "mobile", phone: "mobile", mobilenumber: "mobile", phonenumber: "mobile", contactnumber: "mobile",
  email: "email", emailid: "email", emailaddress: "email",
  pincode: "pinCode", pin: "pinCode", zip: "pinCode", zipcode: "pinCode", postcode: "pinCode", postalcode: "pinCode",
  altmobile: "altMobile", alternatemobile: "altMobile", alternatenumber: "altMobile",
  city: "city", town: "city", state: "state", address: "address",
  model: "interestedModel", interestedmodel: "interestedModel", vehicle: "interestedModel",
  consent: "consent", notes: "notes", remarks: "notes",
  dealercode: "dealerCode", dealer: "dealerCode",
};

export const IMPORT_TEMPLATE =
  "name,mobile,email,pin_code,alt_mobile,city,state,address,model,consent,notes,dealer_code\n" +
  'Asha Rao,9820011122,asha@example.com,411001,,Pune,Maharashtra,"12 MG Road, Camp",City,yes,Referred by Ravi,\n';

export type ImportRow = {
  line: number; name: string; mobile: string;
  status: "ready" | "added" | "error";
  reason: string | null; customerId?: string; code?: string;
};

export async function importDirectCustomers(
  s: CrmScope,
  v: { csv: string; dryRun: boolean; dealerId?: string | null },
): Promise<{ rows: ImportRow[]; ready: number; added: number; errors: number; missingColumns: string[] }> {
  const table = parseCsv(v.csv);
  if (table.length < 2) throw new HttpError(422, "The file has no customer rows — keep the header row and add one customer per line.");
  const header = table[0].cells.map((h) => COLUMNS[headerKey(h)] ?? null);
  const missingColumns = (["name", "mobile", "email", "pinCode"] as const).filter((c) => !header.includes(c));
  if (missingColumns.length)
    return { rows: [], ready: 0, added: 0, errors: 0, missingColumns: missingColumns.map((c) => (c === "pinCode" ? "pin_code" : c)) };
  const body = table.slice(1);
  if (body.length > IMPORT_MAX_ROWS) throw new HttpError(422, `Up to ${IMPORT_MAX_ROWS} customers per file — split it and upload in parts.`);

  const central = s.level === "central" || s.level === "region";
  // Dealer codes in the file (central only) → ids, in one query.
  const codes = new Set<string>();
  const parsed = body.map((r) => {
    const rec: Record<string, string> = {};
    header.forEach((field, i) => { if (field) rec[field] = (r.cells[i] ?? "").trim(); });
    if (rec.dealerCode) codes.add(rec.dealerCode.toUpperCase());
    return { line: r.line, rec };
  });
  const dealers = central && codes.size
    ? await prisma.dealer.findMany({ where: { code: { in: [...codes] } }, select: { id: true, code: true } })
    : [];
  const dealerByCode = new Map(dealers.map((d) => [d.code.toUpperCase(), d.id]));
  // Models must be ones on Seeka's product list; matched without caring about case.
  const models = new Map((await vehicleModels()).map((m) => [m.name.toLowerCase(), m.name]));
  const existing = await existingByMobile(s, parsed.flatMap((p) => [p.rec.mobile ?? "", p.rec.altMobile ?? ""]));
  const taken = new Map<string, { code: string; name: string; hidden?: true }>();
  for (const c of existing) {
    taken.set(c.mobile, c);
    if (c.altMobile) taken.set(c.altMobile, c);
  }

  const seen = new Map<string, number>(); // mobile → first line in this file
  const rows: ImportRow[] = [];
  for (const { line, rec } of parsed) {
    const base = { line, name: rec.name ?? "", mobile: rec.mobile ?? "" };
    const fail = (reason: string) => rows.push({ ...base, status: "error", reason });
    const consentRaw = (rec.consent ?? "").toLowerCase();
    const candidate = {
      ...rec,
      consent: ["yes", "y", "true", "1", "agreed"].includes(consentRaw),
      dealerId: central ? (rec.dealerCode ? dealerByCode.get(rec.dealerCode.toUpperCase()) ?? "__unknown__" : v.dealerId || null) : null,
    };
    if (candidate.dealerId === "__unknown__") { fail(`No dealership with code “${rec.dealerCode}”.`); continue; }
    if (central && !candidate.dealerId) { fail("Pick a dealership for the file, or fill dealer_code on this row."); continue; }
    const model = rec.interestedModel?.trim();
    if (model && !models.has(model.toLowerCase())) { fail(`Model “${model}” isn't on Seeka's product list.`); continue; }
    const check = directCustomerSchema.safeParse({ ...candidate, interestedModel: model ? models.get(model.toLowerCase()) : null });
    if (!check.success) { fail([...new Set(check.error.issues.map((i) => i.message))].join("; ")); continue; }
    const mobile = normalizeMobile(check.data.mobile);
    const alt = check.data.altMobile ? normalizeMobile(check.data.altMobile) : null;
    const dup = taken.get(mobile) ?? (alt ? taken.get(alt) : undefined);
    if (dup) { fail(`Already a customer: ${dupText(dup)}.`); continue; }
    const again = seen.get(mobile) ?? (alt ? seen.get(alt) : undefined);
    if (again) { fail(`Same mobile as line ${again} in this file.`); continue; }
    seen.set(mobile, line);
    if (alt) seen.set(alt, line);

    if (v.dryRun) { rows.push({ ...base, status: "ready", reason: null }); continue; }
    try {
      const made = await createDirectCustomer(s, check.data);
      rows.push({ ...base, status: "added", reason: null, customerId: made.customerId, code: made.code });
    } catch (e) {
      // One bad row never stops the rest.
      fail(e instanceof HttpError ? e.message : "Couldn't add this customer.");
    }
  }
  const count = (st: ImportRow["status"]) => rows.filter((r) => r.status === st).length;
  if (!v.dryRun && count("added"))
    await recordAudit(prisma, {
      entity: "CrmCustomer", entityId: "import", action: "IMPORTED", actor: s.userName,
      detail: { added: count("added"), errors: count("error") },
    });
  return { rows, ready: count("ready"), added: count("added"), errors: count("error"), missingColumns: [] };
}
