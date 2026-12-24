import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { allocationTargets } from "@/lib/services/allocations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await allocationTargets());
  } catch (e) {
    return errorResponse(e);
  }
}
