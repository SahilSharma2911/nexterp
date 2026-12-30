import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { assertLead } from "@/lib/crm-scope";
import { normalizeMobile } from "@/lib/crm-rules";
import type { CrmScope } from "@/lib/crm-access";

// A lead is only a contact until someone working it converts it into a
// customer; only then is the person listed under Customers. Booking a vehicle
// or adding a direct buyer makes them a customer on the spot.

export const convertLeadSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email").max(160),
  pinCode: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit PIN code"),
  altMobile: z.string().trim().optional().nullable()
    .refine((v) => !v || normalizeMobile(v).length === 10, "Alternate mobile must be 10 digits"),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
});
export type ConvertLeadValues = z.infer<typeof convertLeadSchema>;

export async function convertLeadToCustomer(s: CrmScope, leadId: string, raw: unknown) {
  const v = convertLeadSchema.parse(raw);
  const l = await assertLead(s, leadId);
  const lead = await prisma.lead.findUniqueOrThrow({
    where: { id: leadId },
    select: { name: true, acceptanceStatus: true, customer: { select: { id: true, code: true, convertedAt: true } } },
  });
  if (lead.customer.convertedAt) throw new HttpError(409, `Already a customer (${lead.customer.code}).`);
  if (l.status === "LOST") throw new HttpError(422, "This lead is marked lost — re-open it before converting.");
  if (l.dealerId && lead.acceptanceStatus === "PENDING")
    throw new HttpError(422, "The dealership has to accept this lead before it can be converted.");

  await prisma.crmCustomer.update({
    where: { id: lead.customer.id },
    data: {
      name: v.name, email: v.email, pinCode: v.pinCode,
      altMobile: v.altMobile ? normalizeMobile(v.altMobile) : undefined,
      city: v.city || undefined, state: v.state || undefined, address: v.address || undefined,
      convertedAt: new Date(), convertedBy: s.userName, convertedLeadId: leadId,
    },
  });
  await recordAudit(prisma, {
    entity: "Lead", entityId: leadId, entityLabel: lead.name, action: "CONVERTED_TO_CUSTOMER",
    actor: s.userName, detail: { customer: lead.customer.code },
  });
  return { customerId: lead.customer.id, code: lead.customer.code };
}

/** Make the person a customer if they aren't one yet (a booking, a direct sale). */
export async function ensureCustomer(customerId: string, by: string, leadId?: string | null) {
  await prisma.crmCustomer.updateMany({
    where: { id: customerId, convertedAt: null },
    data: { convertedAt: new Date(), convertedBy: by, convertedLeadId: leadId ?? null },
  });
}
