import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { visibleStoreIds } from "@/lib/services/production-stores";
import {
  createManufacturingRequisition,
  listManufacturingRequisitions,
} from "@/lib/services/purchase-requisition";

export const dynamic = "force-dynamic";

const schema = z.object({
  departmentId: z.string().optional().nullable(),
  requiredBy: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
  lines: z
    .array(z.object({ itemId: z.string().min(1), qty: z.number().positive() }))
    .min(1, "Add at least one item"),
});

export async function GET() {
  try {
    const session = await getSession();
    const scope = await visibleStoreIds(session);
    return NextResponse.json(await listManufacturingRequisitions(scope));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "manufacturing"))
      return NextResponse.json(
        { error: "You don't have permission to raise a material request" },
        { status: 403 },
      );
    const values = schema.parse(await req.json());
    const res = await createManufacturingRequisition(values, session.name);
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
