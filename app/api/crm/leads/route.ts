import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { captureLeadSchema } from "@/modules/crm/leads/schema";
import { captureLead, listLeads } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const data = await listLeads(parseListParams(sp), {
    status: sp.get("status") ?? undefined,
    dealerId: sp.get("dealer") ?? undefined,
    unassigned: sp.get("unassigned") === "1",
  });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = captureLeadSchema.parse(await req.json());
    const row = await captureLead(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
