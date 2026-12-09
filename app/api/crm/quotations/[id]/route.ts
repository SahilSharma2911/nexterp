import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { updateQuotationStatus } from "@/lib/services/crm-sales";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try { const { id } = await params; const { status } = await req.json(); await updateQuotationStatus(id, status); return NextResponse.json({ ok: true }); }
  catch (e) { return errorResponse(e); }
}
