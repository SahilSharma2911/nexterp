import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { dispatchSchema } from "@/modules/dms/vehicles/lifecycle-schema";
import { dispatchVehicle, dispatchAllocationBatch } from "@/lib/services/vehicle-lifecycle";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { applyToBatch, ...values } = dispatchSchema.parse(await req.json().catch(() => ({})));
    const session = await getSession();
    if (applyToBatch) {
      const { count } = await dispatchAllocationBatch(id, values, session?.name);
      return NextResponse.json({ ok: true, count });
    }
    await dispatchVehicle(id, values, session?.name);
    return NextResponse.json({ ok: true, count: 1 });
  } catch (e) {
    return errorResponse(e);
  }
}
