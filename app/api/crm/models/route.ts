import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { vehicleModels } from "@/lib/services/crm-models";

export const dynamic = "force-dynamic";

// Vehicle models for CRM pickers — Seeka's sellable products (Stock → Products).
export async function GET() {
  try {
    await getCrmScope();
    return NextResponse.json(await vehicleModels());
  } catch (e) {
    return errorResponse(e);
  }
}
