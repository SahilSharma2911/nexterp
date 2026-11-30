import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { addSupplierDocument } from "@/lib/services/suppliers";

export const dynamic = "force-dynamic";

const schema = z.object({
  docType: z.string().trim().min(1),
  fileName: z.string().trim().min(1),
  fileUrl: z.string().trim().min(1),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = schema.parse(await req.json());
    const session = await getSession();
    await addSupplierDocument(id, { ...body, uploadedBy: session?.email });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
