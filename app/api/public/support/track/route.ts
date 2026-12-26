import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { trackPublicTicket } from "@/lib/services/crm-support-public";
import { assertBodySize, assertSameSite } from "@/lib/public-request";

export const dynamic = "force-dynamic";

// Track-your-ticket: ticket number + the mobile it was raised with.
const body = z.object({ ticket: z.string().trim().min(3).max(40), mobile: z.string().trim().min(10).max(20) });

export async function POST(req: NextRequest) {
  try {
    assertBodySize(req, 2_000);
    assertSameSite(req);
    const v = body.parse(await req.json());
    return NextResponse.json(await trackPublicTicket(v.ticket, v.mobile));
  } catch (e) {
    return errorResponse(e);
  }
}
