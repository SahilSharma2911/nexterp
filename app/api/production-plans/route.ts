import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { planFormSchema } from "@/features/production-plans/schema";
import {
  createProductionPlan,
  listProductionPlans,
} from "@/lib/services/production-plans";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const data = await listProductionPlans(parseListParams(req.nextUrl.searchParams));
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = planFormSchema.parse(await req.json());
    const row = await createProductionPlan(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
