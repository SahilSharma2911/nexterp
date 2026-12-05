import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { fulfilItemRequest } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    return NextResponse.json(await fulfilItemRequest(id));
  } catch (e) {
    return errorResponse(e);
  }
}
