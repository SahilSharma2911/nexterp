import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { addPhotoSchema } from "@/modules/dms/pdi/schema";
import { addPdiPhoto } from "@/lib/services/pdi";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = addPhotoSchema.parse(await req.json());
    const session = await getSession();
    const row = await addPdiPhoto(id, values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
