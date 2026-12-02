import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { updateDefectSchema } from "@/modules/dms/pdi/schema";
import { removePdiDefect, updatePdiDefect } from "@/lib/services/pdi";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; defectId: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { defectId } = await params;
    const values = updateDefectSchema.parse(await req.json());
    const session = await getSession();
    const row = await updatePdiDefect(defectId, values, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { defectId } = await params;
    await removePdiDefect(defectId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
