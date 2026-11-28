import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { rackFormSchema } from "@/features/racks/schema";
import { createRack, listRacks } from "@/lib/services/racks";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const warehouseId = sp.get("warehouseId") ?? undefined;
  const data = await listRacks(parseListParams(sp), { warehouseId });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = rackFormSchema.parse(await req.json());
    const row = await createRack(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
