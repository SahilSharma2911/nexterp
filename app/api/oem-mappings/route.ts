import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { oemMappingSchema } from "@/modules/dms/oem-claims/schema";
import {
  deleteOemMapping,
  listOemMappings,
  upsertOemMapping,
} from "@/lib/services/oem-claims";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await listOemMappings());
}

export async function PUT(req: NextRequest) {
  try {
    const values = oemMappingSchema.parse(await req.json());
    await upsertOemMapping(values);
    return NextResponse.json(await listOemMappings());
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const component = req.nextUrl.searchParams.get("component");
    if (!component)
      return NextResponse.json({ message: "component required" }, { status: 400 });
    await deleteOemMapping(component);
    return NextResponse.json(await listOemMappings());
  } catch (e) {
    return errorResponse(e);
  }
}
