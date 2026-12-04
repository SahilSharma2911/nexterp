import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { customerFormSchema } from "@/features/customers/schema";
import {
  deleteCustomer,
  getCustomerById,
  updateCustomer,
} from "@/lib/services/customers";
import { getSession } from "@/lib/auth";
import { canSeeFinancialPii, maskCustomerPii } from "@/lib/field-mask";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getCustomerById(id);
  if (!row)
    return NextResponse.json({ message: "Customer not found" }, { status: 404 });
  const session = await getSession();
  return NextResponse.json(
    maskCustomerPii(row, canSeeFinancialPii(session?.role)),
  );
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = customerFormSchema.parse(await req.json());
    const row = await updateCustomer(id, values);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await deleteCustomer(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
