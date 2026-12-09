import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { warrantyPlanFormSchema } from "@/modules/dms/warranty-plans/schema";
import {
  createWarrantyPlan,
  listWarrantyPlans,
} from "@/lib/services/warranty-plans";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const data = await listWarrantyPlans(parseListParams(sp), {
    active: sp.get("active") ?? undefined,
  });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = warrantyPlanFormSchema.parse(await req.json());
    const row = await createWarrantyPlan(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
