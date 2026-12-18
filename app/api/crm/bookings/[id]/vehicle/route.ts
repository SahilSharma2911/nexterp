import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { z } from "zod";
import { bookingFulfilment, linkBookingVehicle, linkableVehicles } from "@/lib/services/crm-fulfilment";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({ vehicleId: z.string().nullable() });

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const { vehicleId } = body.parse(await req.json());
    await linkBookingVehicle(s, id, vehicleId);
    return NextResponse.json(await bookingFulfilment(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}

// Vehicles that can be linked to this booking (dealer-scoped via the booking).
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await linkableVehicles(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
