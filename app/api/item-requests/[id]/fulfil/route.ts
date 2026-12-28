import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { fulfilItemRequest } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    return NextResponse.json(await fulfilItemRequest(id, body?.note ?? null));
  } catch (e) {
    return errorResponse(e);
  }
}
