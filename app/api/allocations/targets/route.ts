import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { allocationTargets } from "@/lib/services/allocations";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const mine = req.nextUrl.searchParams.get("mine") === "1";
    const session = await getSession();
    return NextResponse.json(await allocationTargets(session, mine));
  } catch (e) {
    return errorResponse(e);
  }
}
