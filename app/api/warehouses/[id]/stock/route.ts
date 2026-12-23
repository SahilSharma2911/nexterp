import { NextResponse, type NextRequest } from "next/server";
import { warehouseStock } from "@/lib/services/warehouses";
import { getSession } from "@/lib/auth";
import { canViewStore } from "@/lib/services/production-stores";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  // A production-team user may only read their own store's stock.
  if (!canViewStore(session, id))
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  return NextResponse.json(await warehouseStock(id));
}
