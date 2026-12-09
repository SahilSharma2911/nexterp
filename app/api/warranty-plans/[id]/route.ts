import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { warrantyPlanFormSchema } from "@/modules/dms/warranty-plans/schema";
import {
  deleteWarrantyPlan,
  getWarrantyPlan,
  updateWarrantyPlan,
} from "@/lib/services/warranty-plans";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getWarrantyPlan(id);
  if (!row)
    return NextResponse.json({ message: "Plan not found" }, { status: 404 });
  return NextResponse.json(row);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = warrantyPlanFormSchema.parse(await req.json());
    const row = await updateWarrantyPlan(id, values);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await deleteWarrantyPlan(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
