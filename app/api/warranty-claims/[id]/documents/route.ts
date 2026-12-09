import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { setDocumentsSchema } from "@/modules/dms/warranty-claims/lines-schema";
import { getClaimLines, setClaimDocuments } from "@/lib/services/claim-lines";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = setDocumentsSchema.parse(await req.json());
    await setClaimDocuments(id, values);
    return NextResponse.json(await getClaimLines(id));
  } catch (e) {
    return errorResponse(e);
  }
}
