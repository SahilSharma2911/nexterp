import { NextResponse, type NextRequest } from "next/server";
import { purchaseOrderByBarcode } from "@/lib/services/purchase-order";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code") ?? "";
  return NextResponse.json(await purchaseOrderByBarcode(code));
}
