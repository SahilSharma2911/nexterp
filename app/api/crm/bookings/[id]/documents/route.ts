import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { bookingDocSchema } from "@/modules/crm/fulfilment/schema";
import { addBookingDocument, removeBookingDocument } from "@/lib/services/crm-booking-pipeline";
import { bookingFulfilment } from "@/lib/services/crm-fulfilment";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await addBookingDocument(s, id, bookingDocSchema.parse(await req.json()));
    return NextResponse.json(await bookingFulfilment(s, id), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const docId = req.nextUrl.searchParams.get("doc");
    if (!docId) return NextResponse.json({ message: "doc required" }, { status: 400 });
    await removeBookingDocument(s, id, docId);
    return NextResponse.json(await bookingFulfilment(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
