import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import {
  getDistributorInfo,
  allocateVehicleToChildDealer,
} from "@/lib/services/distributor-allocation";

export const dynamic = "force-dynamic";

// A distributor re-allocates one of its VIN-tracked vehicles to a dealer.
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });

    const info = await getDistributorInfo(session.dealerId);
    if (!info?.isDistributor)
      return NextResponse.json(
        { message: "Only a distributor can allocate to its dealers" },
        { status: 403 },
      );

    const body = await req.json();
    const result = await allocateVehicleToChildDealer(
      {
        distributorId: session.dealerId,
        vehicleId: String(body.vehicleId ?? ""),
        dealerId: String(body.dealerId ?? ""),
      },
      session.name,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
