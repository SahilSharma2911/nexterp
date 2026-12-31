import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { bookingPriceSchema } from "@/modules/crm/fulfilment/schema";
import { setBookingPrice } from "@/lib/services/crm-booking-payments";
import { bookingFulfilment } from "@/lib/services/crm-fulfilment";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Change the booking price from the platform price (managers, with a reason).
export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await setBookingPrice(s, id, bookingPriceSchema.parse(await req.json()));
    return NextResponse.json(await bookingFulfilment(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
