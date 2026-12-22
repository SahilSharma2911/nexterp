import { NextResponse, type NextRequest } from "next/server";
import { vehicleOptions, warrantyEligibleVehicleOptions } from "@/lib/services/vehicles";

export const dynamic = "force-dynamic";

// ?scope=warranty narrows to sold vehicles that can still be registered for a
// warranty; otherwise the full vehicle list.
export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get("scope");
  if (scope === "warranty")
    return NextResponse.json(await warrantyEligibleVehicleOptions());
  return NextResponse.json(await vehicleOptions());
}
