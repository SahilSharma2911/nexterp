import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { updateItemBasics } from "@/lib/services/items";

export const dynamic = "force-dynamic";

const schema = z.object({
  itemName: z.string().trim().min(1, "Item name is required"),
  salesRate: z.coerce.number().min(0).optional().nullable(),
  modelNo: z.string().trim().optional().nullable(),
  taxCode: z.string().trim().optional().nullable(),
});

// Inline "quick edit" of an item's basics (name, selling price, model no, HSN).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "stock"))
      return NextResponse.json({ message: "Not allowed" }, { status: 403 });
    const { id } = await params;
    const values = schema.parse(await req.json());
    await updateItemBasics(id, values);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
