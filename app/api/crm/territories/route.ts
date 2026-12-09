import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import {
  createTerritory,
  deleteTerritory,
  listTerritories,
} from "@/lib/services/crm-geo";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await listTerritories());
}

export async function POST(req: NextRequest) {
  try {
    await createTerritory(await req.json());
    return NextResponse.json(await listTerritories(), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id required" }, { status: 400 });
    await deleteTerritory(id);
    return NextResponse.json(await listTerritories());
  } catch (e) {
    return errorResponse(e);
  }
}
