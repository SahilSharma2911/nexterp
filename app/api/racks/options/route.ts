import { NextResponse, type NextRequest } from "next/server";
import { rackOptions } from "@/lib/services/racks";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const warehouseId = req.nextUrl.searchParams.get("warehouseId") ?? undefined;
  return NextResponse.json(await rackOptions(warehouseId));
}
