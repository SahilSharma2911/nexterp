import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { bookingSchema } from "@/modules/crm/sales/schema";
import { createBooking, listBookings } from "@/lib/services/crm-sales";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await listBookings(s, { status: req.nextUrl.searchParams.get("status") ?? undefined }));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const r = await createBooking(s, bookingSchema.parse(await req.json()));
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
