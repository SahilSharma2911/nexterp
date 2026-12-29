import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { getDistributorInfo } from "@/lib/services/distributor-allocation";
import { portalAllocateVehicleToDealer } from "@/lib/services/portal-vehicle";

export const dynamic = "force-dynamic";

const schema = z.object({ dealerId: z.string().min(1, "Pick a dealer") });

// Distributor sends an at-distributor vehicle to one of its own dealers.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const info = await getDistributorInfo(session.dealerId);
    if (!info?.isDistributor)
      return NextResponse.json(
        { message: "Only a distributor can allocate to its dealers" },
        { status: 403 },
      );
    const { dealerId } = schema.parse(await req.json());
    await portalAllocateVehicleToDealer(session.dealerId, id, dealerId, session.name);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
