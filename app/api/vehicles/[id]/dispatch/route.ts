import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { dispatchSchema } from "@/modules/dms/vehicles/lifecycle-schema";
import { dispatchVehicle } from "@/lib/services/vehicle-lifecycle";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const values = dispatchSchema.parse(await req.json().catch(() => ({})));
    const session = await getSession();
    await dispatchVehicle(id, values, session?.name);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
