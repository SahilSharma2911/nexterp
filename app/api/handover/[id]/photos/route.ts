import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { addHandoverPhotoSchema } from "@/modules/dms/handover/schema";
import { addHandoverPhoto } from "@/lib/services/handover";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = addHandoverPhotoSchema.parse(await req.json());
    const session = await getSession();
    const row = await addHandoverPhoto(id, values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
