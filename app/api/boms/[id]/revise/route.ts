import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { reviseBom } from "@/lib/services/bom";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const res = await reviseBom(id);
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
