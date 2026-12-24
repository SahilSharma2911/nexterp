import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { productionOutput, type Granularity } from "@/lib/services/production-stats";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const g = req.nextUrl.searchParams.get("granularity");
    const granularity: Granularity = g === "week" ? "week" : "day";
    return NextResponse.json(await productionOutput(granularity));
  } catch (e) {
    return errorResponse(e);
  }
}
