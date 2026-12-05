import { NextResponse, type NextRequest } from "next/server";
import { getItemMovements } from "@/lib/services/item-inventory";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 25));
  return NextResponse.json(await getItemMovements(id, page, limit));
}
