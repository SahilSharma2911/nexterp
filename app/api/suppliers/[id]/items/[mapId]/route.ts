import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { supplierItemSchema } from "@/features/suppliers/schema";
import {
  removeSupplierItem,
  updateSupplierItem,
} from "@/lib/services/supplier-items";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; mapId: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { mapId } = await params;
    const values = supplierItemSchema.parse(await req.json());
    await updateSupplierItem(mapId, values);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { mapId } = await params;
    await removeSupplierItem(mapId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
