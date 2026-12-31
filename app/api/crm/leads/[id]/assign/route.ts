import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { assignSchema } from "@/modules/crm/leads/schema";
import { assignLead, getLead } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const v = assignSchema.parse(await req.json());
    const { pinAdded } = await assignLead(s, id, v.dealerId, v.reason, { addPinToCoverage: v.addPinToCoverage });
    return NextResponse.json({ ...(await getLead(s, id)), pinAdded });
  } catch (e) {
    return errorResponse(e);
  }
}
