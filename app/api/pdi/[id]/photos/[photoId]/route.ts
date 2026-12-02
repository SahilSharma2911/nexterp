import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { removePdiPhoto } from "@/lib/services/pdi";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; photoId: string }> };

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { photoId } = await params;
    await removePdiPhoto(photoId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
