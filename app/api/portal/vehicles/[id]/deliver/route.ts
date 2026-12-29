import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { portalDeliverSchema } from "@/modules/dms/vehicles/lifecycle-schema";
import { portalDeliverVehicle } from "@/lib/services/portal-vehicle";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const values = portalDeliverSchema.parse(await req.json());
    await portalDeliverVehicle(session.dealerId, id, values, session.name);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
