import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { respondSchema } from "@/modules/crm/leads/schema";
import { getLead, respondToAssignment } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Dealer accepts or rejects a lead routed to it.
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const v = respondSchema.parse(await req.json());
    await respondToAssignment(s, id, v);
    // A rejected lead leaves this dealer's scope — report the outcome only.
    if (!v.accept) return NextResponse.json({ ok: true, rejected: true });
    return NextResponse.json(await getLead(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
