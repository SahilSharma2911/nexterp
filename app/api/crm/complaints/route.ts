import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { complaintInputSchema } from "@/modules/crm/complaints/schema";
import { createComplaint, listComplaints } from "@/lib/services/crm-complaints";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const q = req.nextUrl.searchParams;
    return NextResponse.json(
      await listComplaints(s, {
        status: q.get("status"), priority: q.get("priority"), overdue: q.get("overdue") === "1",
        customerId: q.get("customerId"), search: q.get("search"),
        stage: q.get("stage"), type: q.get("type"), bookingId: q.get("bookingId"),
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await createComplaint(s, complaintInputSchema.parse(await req.json())), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
