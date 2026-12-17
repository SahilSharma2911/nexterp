import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { createTerritory, deleteTerritory, listTerritories, requireNetworkRead } from "@/lib/services/crm-geo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const s = await getCrmScope();
    requireNetworkRead(s);
    return NextResponse.json(await listTerritories());
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    await createTerritory(s, await req.json());
    return NextResponse.json(await listTerritories(), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id required" }, { status: 400 });
    await deleteTerritory(s, id);
    return NextResponse.json(await listTerritories());
  } catch (e) {
    return errorResponse(e);
  }
}
