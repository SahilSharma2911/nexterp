import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { storageBinFormSchema } from "@/features/storage-bins/schema";
import {
  createStorageBin,
  listStorageBins,
} from "@/lib/services/storage-bins";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rackId = sp.get("rackId") ?? undefined;
  const warehouseId = sp.get("warehouseId") ?? undefined;
  const data = await listStorageBins(parseListParams(sp), { rackId, warehouseId });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = storageBinFormSchema.parse(await req.json());
    const row = await createStorageBin(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
