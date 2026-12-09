import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { faultCodeFormSchema } from "@/modules/dms/fault-codes/schema";
import {
  deleteFaultCode,
  getFaultCode,
  updateFaultCode,
} from "@/lib/services/fault-codes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getFaultCode(id);
  if (!row)
    return NextResponse.json({ message: "Fault code not found" }, { status: 404 });
  return NextResponse.json(row);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = faultCodeFormSchema.parse(await req.json());
    const row = await updateFaultCode(id, values);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await deleteFaultCode(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
