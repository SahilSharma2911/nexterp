import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { supplierItemSchema } from "@/features/suppliers/schema";
import { addSupplierItem, listSupplierItems } from "@/lib/services/supplier-items";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return NextResponse.json(await listSupplierItems(id));
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = supplierItemSchema.parse(await req.json());
    await addSupplierItem(id, values);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
