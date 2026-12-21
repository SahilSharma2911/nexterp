import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { z } from "zod";
import { customer360 } from "@/lib/services/crm-engagement";
import { setConsent, updateCrmCustomer } from "@/lib/services/crm-comms";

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

const patchBody = z.object({
  consent: z.boolean().optional(),
  name: z.string().optional(),
  email: z.string().optional().nullable(),
  altMobile: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  pinCode: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  preferredChannel: z.enum(["WHATSAPP", "SMS", "EMAIL", "CALL"]).optional().nullable(),
  preferredContactTime: z.string().max(60).optional().nullable(),
});

// Record consent (body { consent }) or edit the customer's details.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const { consent, ...fields } = patchBody.parse(await req.json());
    if (consent !== undefined) await setConsent(s, id, consent);
    if (Object.values(fields).some((v) => v !== undefined))
      await updateCrmCustomer(s, id, fields);
    return NextResponse.json(await customer360(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
