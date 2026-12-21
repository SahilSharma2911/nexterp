import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { complaintUpdateSchema } from "@/modules/crm/complaints/schema";
import { complaintDetail, updateComplaint } from "@/lib/services/crm-complaints";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await complaintDetail(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await updateComplaint(s, id, complaintUpdateSchema.parse(await req.json()));
    return NextResponse.json(await complaintDetail(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
