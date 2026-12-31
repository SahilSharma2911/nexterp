import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { PAYMENT_STATUS_OPTIONS } from "@/modules/crm/sales/schema";
import { setPaymentStatus } from "@/lib/services/crm-booking-payments";
import { bookingFulfilment } from "@/lib/services/crm-fulfilment";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ paymentStatus: z.enum(PAYMENT_STATUS_OPTIONS).nullable() });

// Staff pick the payment status themselves — it is never derived from the ledger.
export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await setPaymentStatus(s, id, schema.parse(await req.json()).paymentStatus);
    return NextResponse.json(await bookingFulfilment(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
