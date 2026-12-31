import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { parseListParams } from "@/lib/api-list";
import { manualLeadSchema } from "@/modules/crm/leads/schema";
import { captureLead, listLeads } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(
      await listLeads(s, parseListParams(sp), {
        status: sp.get("status") ?? undefined,
        dealerId: sp.get("dealer") ?? undefined,
        unassigned: sp.get("unassigned") === "1",
        mine: sp.get("mine") === "1",
        pending: sp.get("pending") === "1",
        origin: sp.get("origin") ?? undefined,
        channel: sp.get("channel") ?? undefined,
        converted: sp.get("converted") ?? undefined,
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    // Staff capture: full contact details required (website / ad leads use the public API).
    const values = manualLeadSchema.parse(await req.json());
    const row = await captureLead(values, { scope: s, createdBy: s.userName, forDealerId: values.dealerId ?? null });
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
