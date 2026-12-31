import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { pipelineUpdateSchema } from "@/modules/crm/fulfilment/schema";
import { updatePipeline } from "@/lib/services/crm-booking-pipeline";
import { bookingFulfilment } from "@/lib/services/crm-fulfilment";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Update one section of the booking → delivery pipeline (KYC, payment & finance,
// insurance, registration, subsidy or handover checklist).
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await updatePipeline(s, id, pipelineUpdateSchema.parse(await req.json()));
    return NextResponse.json(await bookingFulfilment(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
