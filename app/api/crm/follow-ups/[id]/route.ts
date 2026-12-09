import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { completeFollowUp } from "@/lib/services/crm-engagement";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(_req: NextRequest, { params }: Ctx) {
  try { const { id } = await params; await completeFollowUp(id); return NextResponse.json({ ok: true }); }
  catch (e) { return errorResponse(e); }
}
