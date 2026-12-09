import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { registerSchema } from "@/modules/dms/warranty-registrations/schema";
import { registerFromPlan } from "@/lib/services/warranty-registrations";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const values = registerSchema.parse(await req.json());
    const row = await registerFromPlan(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
