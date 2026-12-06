import { NextResponse, type NextRequest } from "next/server";
import { supplierByBarcode } from "@/lib/services/suppliers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code") ?? "";
  return NextResponse.json(await supplierByBarcode(code));
}
