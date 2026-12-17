import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { tdUpdateSchema } from "@/modules/crm/engagement/schema";
import { updateTestDrive } from "@/lib/services/crm-engagement";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await updateTestDrive(s, id, tdUpdateSchema.parse(await req.json()));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
