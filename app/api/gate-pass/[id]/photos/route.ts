import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { addGpPhotoSchema } from "@/modules/dms/gate-pass/schema";
import { addGatePassPhoto } from "@/lib/services/gate-pass";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = addGpPhotoSchema.parse(await req.json());
    const session = await getSession();
    const row = await addGatePassPhoto(id, values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
