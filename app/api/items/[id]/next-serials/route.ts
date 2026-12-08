import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { nextSerialNos } from "@/lib/services/serials";

export const dynamic = "force-dynamic";

// GET /api/items/:id/next-serials?count=N — auto-generated Unit IDs for a
// serialized receipt when the supplier gives no serials.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const count = Number(req.nextUrl.searchParams.get("count") ?? "0");
    const serials = await nextSerialNos(id, count);
    return NextResponse.json({ serials });
  } catch (e) {
    return errorResponse(e);
  }
}
