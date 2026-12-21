import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { complaintNoteSchema } from "@/modules/crm/complaints/schema";
import { addComplaintNote, complaintDetail } from "@/lib/services/crm-complaints";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await addComplaintNote(s, id, complaintNoteSchema.parse(await req.json()).body);
    return NextResponse.json(await complaintDetail(s, id), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
