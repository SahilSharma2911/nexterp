import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { setItemTracking } from "@/lib/services/items";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ mode: z.enum(["NONE", "BATCH", "SERIAL"]) });

// POST /api/items/:id/tracking  { mode } — set the item's tracking mode from
// the Stock Entry line. Only allowed while the item has no stock on hand.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    const { mode } = bodySchema.parse(await req.json());
    const res = await setItemTracking(id, mode);
    return NextResponse.json(res);
  } catch (e) {
    return errorResponse(e);
  }
}
