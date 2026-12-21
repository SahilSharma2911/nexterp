import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { decideStockEntry } from "@/lib/services/stock-entry";

export const dynamic = "force-dynamic";

const body = z.object({ approve: z.boolean(), reason: z.string().optional() });

// Approve or reject a stock entry that was sent for approval.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const decision = body.parse(await req.json());
    const session = await getSession();
    await decideStockEntry(id, decision, session?.name, {
      id: session?.id,
      name: session?.name,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
