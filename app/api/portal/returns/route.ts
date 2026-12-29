import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { createPortalDealerReturn } from "@/lib/services/dealer-returns";

export const dynamic = "force-dynamic";

// A dealer raises a return / replacement from their own stock.
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });

    const body = await req.json();
    const result = await createPortalDealerReturn(
      session.dealerId,
      {
        reason: String(body.reason ?? ""),
        remarks: body.remarks ?? null,
        lines: Array.isArray(body.lines) ? body.lines : [],
        target: body.target === "distributor" ? "distributor" : "seeka",
      },
      session.name,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
