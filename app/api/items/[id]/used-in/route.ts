import { NextResponse, type NextRequest } from "next/server";
import { getProductsUsingItem } from "@/lib/services/items";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Products whose associated-items list includes this item (reverse lookup).
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return NextResponse.json(await getProductsUsingItem(id));
}
