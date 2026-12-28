import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { getWhatsAppSettings, saveWhatsAppSettings } from "@/lib/services/whatsapp";

export const dynamic = "force-dynamic";

// WhatsApp Business account for automatic customer messages — central only.
const body = z.object({
  phoneNumberId: z.string().trim().min(1).max(40),
  accessToken: z.string().max(2000).optional().nullable(),
  displayNumber: z.string().trim().max(40).optional().nullable(),
  language: z.string().trim().max(10),
  templates: z.record(z.string(), z.string().max(512)),
  active: z.boolean(),
});

export async function GET() {
  try {
    return NextResponse.json(await getWhatsAppSettings(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await saveWhatsAppSettings(s, body.parse(await req.json())));
  } catch (e) {
    return errorResponse(e);
  }
}
