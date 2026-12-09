import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { bookingSchema } from "@/modules/crm/sales/schema";
import { createBooking, listBookings } from "@/lib/services/crm-sales";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  return NextResponse.json(await listBookings({ status: req.nextUrl.searchParams.get("status") ?? undefined }));
}
export async function POST(req: NextRequest) {
  try { const v = bookingSchema.parse(await req.json()); const r = await createBooking(v); return NextResponse.json(r, { status: 201 }); }
  catch (e) { return errorResponse(e); }
}
