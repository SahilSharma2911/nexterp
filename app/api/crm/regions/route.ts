import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { createRegion, deleteRegion, listRegions } from "@/lib/services/crm-geo";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await listRegions());
}

export async function POST(req: NextRequest) {
  try {
    await createRegion(await req.json());
    return NextResponse.json(await listRegions(), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id required" }, { status: 400 });
    await deleteRegion(id);
    return NextResponse.json(await listRegions());
  } catch (e) {
    return errorResponse(e);
  }
}
