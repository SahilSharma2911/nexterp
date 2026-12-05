import { NextResponse, type NextRequest } from "next/server";
import { getItemRequest } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const r = await getItemRequest(id);
  if (!r) return NextResponse.json({ message: "Item request not found" }, { status: 404 });
  return NextResponse.json(r);
}
