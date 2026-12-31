import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { bookingPaymentSchema } from "@/modules/crm/fulfilment/schema";
import { addBookingPayment, listBookingPayments } from "@/lib/services/crm-booking-payments";
import { bookingFulfilment } from "@/lib/services/crm-fulfilment";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// The booking's payments ledger (newest first, voided entries marked).
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await listBookingPayments(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}

// Record a receipt or refund; answers with the refreshed booking.
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await addBookingPayment(s, id, bookingPaymentSchema.parse(await req.json()));
    return NextResponse.json(await bookingFulfilment(s, id), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
