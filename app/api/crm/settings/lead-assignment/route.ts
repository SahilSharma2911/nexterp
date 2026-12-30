import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { getAssignSettings, setAssignSettings } from "@/lib/services/crm-sales-assign";

export const dynamic = "force-dynamic";

// How a dealership's accepted leads reach its salespeople (manual / automatic).
// The dealer owner / manager sets their own; central picks a dealership (?dealer=).
const body = z.object({
  mode: z.enum(["MANUAL", "AUTO"]),
  /** Also hand out the leads already waiting without a salesperson. */
  assignWaiting: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await getAssignSettings(s, req.nextUrl.searchParams.get("dealer")));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(
      await setAssignSettings(s, req.nextUrl.searchParams.get("dealer"), body.parse(await req.json())),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
