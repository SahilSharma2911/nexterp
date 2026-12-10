import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { errorResponse } from "@/lib/api-server";
import { createDealerRequest } from "@/lib/services/dealer-portal";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  lines: z
    .array(z.object({ itemId: z.string().min(1), qty: z.number().positive() }))
    .min(1, "Add at least one item"),
  priority: z.enum(["URGENT", "HIGH", "NORMAL", "LOW"]).optional(),
  requiredBy: z.string().optional().nullable(),
  purpose: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
});

// Dealer raises a stock request from the portal. The dealer is taken from the
// session — never the client — so a dealer can only ever request for itself.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "DEALER" || !session.dealerId) {
    return NextResponse.json({ message: "Dealer portal access only." }, { status: 403 });
  }
  try {
    const body = bodySchema.parse(await req.json());
    const created = await createDealerRequest(session.dealerId, body, session.email);
    return NextResponse.json(created, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
