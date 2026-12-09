import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { assignSchema } from "@/modules/crm/leads/schema";
import { assignLead, getLead } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const v = assignSchema.parse(await req.json());
    await assignLead(id, v.dealerId, v.reason);
    return NextResponse.json(await getLead(id));
  } catch (e) {
    return errorResponse(e);
  }
}
