import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { z } from "zod";
import { customer360 } from "@/lib/services/crm-engagement";
import { setConsent } from "@/lib/services/crm-comms";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await customer360(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}

const patchBody = z.object({ consent: z.boolean() });

// Record / withdraw the customer's communication consent.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await setConsent(s, id, patchBody.parse(await req.json()).consent);
    return NextResponse.json(await customer360(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
