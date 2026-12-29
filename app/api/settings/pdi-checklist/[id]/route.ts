import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { pdiChecklistUpdateSchema } from "@/features/pdi-checklist/schema";
import {
  deletePdiChecklistItem,
  updatePdiChecklistItem,
} from "@/lib/services/pdi-checklist";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const values = pdiChecklistUpdateSchema.parse(await req.json());
    return NextResponse.json(await updatePdiChecklistItem(id, values));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await deletePdiChecklistItem(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
