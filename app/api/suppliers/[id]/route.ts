import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { supplierFormSchema } from "@/features/suppliers/schema";
import {
  deleteSupplier,
  getSupplierById,
  updateSupplier,
} from "@/lib/services/suppliers";
import { getSession } from "@/lib/auth";
import { canSeeFinancialPii, maskSupplierPii } from "@/lib/field-mask";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getSupplierById(id);
  if (!row)
    return NextResponse.json({ message: "Supplier not found" }, { status: 404 });
  const session = await getSession();
  return NextResponse.json(
    maskSupplierPii(row, canSeeFinancialPii(session?.role)),
  );
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = supplierFormSchema.parse(await req.json());
    const row = await updateSupplier(id, values);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await deleteSupplier(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
