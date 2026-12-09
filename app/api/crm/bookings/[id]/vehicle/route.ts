import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { linkBookingVehicle, bookingFulfilment } from "@/lib/services/crm-fulfilment";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const { vehicleId } = (await req.json()) as { vehicleId: string | null };
    await linkBookingVehicle(id, vehicleId);
    return NextResponse.json(await bookingFulfilment(id));
  } catch (e) { return errorResponse(e); }
}
