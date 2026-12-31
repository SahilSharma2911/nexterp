import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { reasonSchema } from "@/modules/crm/fulfilment/schema";
import { voidBookingPayment } from "@/lib/services/crm-booking-payments";
import { bookingFulfilment } from "@/lib/services/crm-fulfilment";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; paymentId: string }> };

// Payments are never deleted — a wrong one is voided with a reason (managers).
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id, paymentId } = await params;
    const { reason } = reasonSchema.parse(await req.json());
    await voidBookingPayment(s, id, paymentId, reason);
    return NextResponse.json(await bookingFulfilment(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
