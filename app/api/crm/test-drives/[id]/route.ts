import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { tdUpdateSchema } from "@/modules/crm/engagement/schema";
import { updateTestDrive } from "@/lib/services/crm-engagement";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try { const { id } = await params; const v = tdUpdateSchema.parse(await req.json()); await updateTestDrive(id, v); return NextResponse.json({ ok: true }); }
  catch (e) { return errorResponse(e); }
}
