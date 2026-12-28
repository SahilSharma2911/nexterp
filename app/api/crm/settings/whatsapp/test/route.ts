import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { testWhatsApp } from "@/lib/services/whatsapp";

export const dynamic = "force-dynamic";

// Sends Meta's "hello_world" template to the given mobile to check the setup.
export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const { mobile } = z.object({ mobile: z.string().trim().min(10).max(20) }).parse(await req.json());
    return NextResponse.json(await testWhatsApp(s, mobile));
  } catch (e) {
    return errorResponse(e);
  }
}
