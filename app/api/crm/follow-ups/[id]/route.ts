import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { followUpUpdateSchema } from "@/modules/crm/engagement/schema";
import { updateFollowUp } from "@/lib/services/crm-engagement";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    // Older clients send no body = "mark complete".
    const raw = await req.json().catch(() => ({ action: "complete" }));
    await updateFollowUp(s, id, followUpUpdateSchema.parse(raw));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
