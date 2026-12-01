import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { dispatchSchema } from "@/features/delivery-note/schema";
import { dispatchDeliveryNote } from "@/lib/services/delivery-note";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const t = dispatchSchema.parse(await req.json().catch(() => ({})));
    await dispatchDeliveryNote(id, t);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
