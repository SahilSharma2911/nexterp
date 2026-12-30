import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { RATE_LIMIT_PER_MIN, verifyApiKey } from "@/lib/services/crm-public";
import { captureLead } from "@/lib/services/crm-leads";
import { captureLeadSchema } from "@/modules/crm/leads/schema";

export const dynamic = "force-dynamic";

// Public lead capture (PRD §7.3): website forms and ad platforms POST here with
// an `x-api-key` header. Send `externalRef` (your form / ad lead id) so a retry
// never creates a duplicate lead.
const body = captureLeadSchema.extend({
  source: z.string().trim().optional(),
  externalRef: z.string().trim().max(120).optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    // Reject oversized bodies before touching the database.
    if (Number(req.headers.get("content-length") ?? 0) > 16_000)
      return NextResponse.json({ message: "Request body too large" }, { status: 413 });
    const key = await verifyApiKey(req.headers.get("x-api-key"));
    const v = body.parse(await req.json());
    const r = await captureLead(
      { ...v, source: v.source || key.source },
      { scope: null, createdBy: `API · ${key.name}`, ownerDealerId: key.dealerId, channel: "WEBSITE" },
    );
    return NextResponse.json(
      { id: r.id, lead: r.name, assignedDealer: r.dealer },
      { status: 201, headers: { "X-RateLimit-Limit": String(RATE_LIMIT_PER_MIN) } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
