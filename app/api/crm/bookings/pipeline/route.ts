import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { bookingPipelineSummary } from "@/lib/services/crm-booking-pipeline";

export const dynamic = "force-dynamic";

// Booking → delivery dashboard: KPIs, stage funnel, KYC & subsidy summary and
// every visible booking with the stage it is waiting on.
export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const q = req.nextUrl.searchParams;
    return NextResponse.json(
      await bookingPipelineSummary(s, { dealerId: q.get("dealerId"), status: q.get("status") ?? undefined, balance: q.get("balance") }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
