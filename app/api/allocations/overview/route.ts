import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { distributionOverview } from "@/lib/services/allocations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSession();
    return NextResponse.json(await distributionOverview(session));
  } catch (e) {
    return errorResponse(e);
  }
}
