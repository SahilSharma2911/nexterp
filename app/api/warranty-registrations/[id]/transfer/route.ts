import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { transferSchema } from "@/modules/dms/warranty-registrations/schema";
import { transferRegistration } from "@/lib/services/warranty-registrations";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const values = transferSchema.parse(await req.json());
    await transferRegistration(values);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
