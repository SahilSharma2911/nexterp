import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, HttpError } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { ticketContext } from "@/lib/services/crm-complaints";

export const dynamic = "force-dynamic";

// The customer's bookings, vehicles and service visits + the suggested stage,
// for the raise-ticket form.
export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const customerId = req.nextUrl.searchParams.get("customerId");
    if (!customerId) throw new HttpError(422, "customerId is required");
    return NextResponse.json(await ticketContext(s, customerId));
  } catch (e) {
    return errorResponse(e);
  }
}
