import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { DEALER_DOC_TYPES } from "@/lib/dealer-lifecycle";
import { addDealerDocument, dealerLifecycle, removeDealerDocument } from "@/lib/services/dealer-lifecycle";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({
  type: z.enum(DEALER_DOC_TYPES),
  name: z.string().trim().max(200),
  url: z.string().min(1, "Upload the file first"),
});

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await addDealerDocument(id, body.parse(await req.json()));
    return NextResponse.json(await dealerLifecycle(id), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const docId = req.nextUrl.searchParams.get("doc");
    if (!docId) return NextResponse.json({ message: "doc required" }, { status: 400 });
    await removeDealerDocument(id, docId);
    return NextResponse.json(await dealerLifecycle(id));
  } catch (e) {
    return errorResponse(e);
  }
}
