import { NextResponse, type NextRequest } from "next/server";
import { availableQty } from "@/lib/services/reservations";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const itemId = sp.get("itemId");
  const warehouseId = sp.get("warehouseId");
  if (!itemId || !warehouseId) {
    return NextResponse.json({ onHand: 0, reserved: 0, held: 0, available: 0 });
  }
  return NextResponse.json(await availableQty(itemId, warehouseId));
}
