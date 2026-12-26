import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanNav, sessionCanWrite } from "@/lib/permissions";
import { createDealerReturn, listDealerReturns } from "@/lib/services/dealer-returns";

export const dynamic = "force-dynamic";

const schema = z.object({
  dealerWarehouseId: z.string().min(1),
  reason: z.string().min(1),
  remarks: z.string().optional().nullable(),
  lines: z
    .array(z.object({ itemId: z.string().min(1), qty: z.number().positive() }))
    .min(1, "Add at least one item"),
});

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !sessionCanNav(session, "stock"))
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const dealer = req.nextUrl.searchParams.get("dealer") || undefined;
    return NextResponse.json(await listDealerReturns(dealer));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "stock"))
      return NextResponse.json(
        { error: "You don't have permission to raise a dealer return" },
        { status: 403 },
      );
    const values = schema.parse(await req.json());
    const res = await createDealerReturn(values, session.name);
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
