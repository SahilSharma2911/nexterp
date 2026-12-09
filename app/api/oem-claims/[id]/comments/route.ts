import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { oemCommentSchema } from "@/modules/dms/oem-claims/schema";
import { addOemComment } from "@/lib/services/oem-claims";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = oemCommentSchema.parse(await req.json());
    const row = await addOemComment(id, values);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
