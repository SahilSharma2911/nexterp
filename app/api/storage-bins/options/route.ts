import { NextResponse, type NextRequest } from "next/server";
import { storageBinOptions } from "@/lib/services/storage-bins";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rackId = sp.get("rackId") ?? undefined;
  const warehouseId = sp.get("warehouseId") ?? undefined;
  return NextResponse.json(await storageBinOptions({ rackId, warehouseId }));
}
