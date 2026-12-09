import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { updateBookingStatus } from "@/lib/services/crm-sales";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try { const { id } = await params; const v = await req.json(); await updateBookingStatus(id, v); return NextResponse.json({ ok: true }); }
  catch (e) { return errorResponse(e); }
}
