import { NextResponse, type NextRequest } from "next/server";
import {
  vehicleOptions,
  warrantyEligibleVehicleOptions,
  warrantyCoveredVehicleOptions,
} from "@/lib/services/vehicles";

export const dynamic = "force-dynamic";

// ?scope=warranty → sold vehicles that can still be registered for a warranty.
// ?scope=covered  → vehicles that already carry an active warranty (for
//                   eligibility checks). Otherwise the full vehicle list.
export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get("scope");
  if (scope === "warranty")
    return NextResponse.json(await warrantyEligibleVehicleOptions());
  if (scope === "covered")
    return NextResponse.json(await warrantyCoveredVehicleOptions());
  return NextResponse.json(await vehicleOptions());
}
