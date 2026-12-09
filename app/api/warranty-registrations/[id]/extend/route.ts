import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { extendSchema } from "@/modules/dms/warranty-registrations/schema";
import { extendCoverage } from "@/lib/services/warranty-registrations";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const values = extendSchema.parse(await req.json());
    await extendCoverage(values);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
