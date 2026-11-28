import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { itemImportRequestSchema } from "@/features/items/bulk-schema";
import { bulkImportItems } from "@/lib/services/items";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { rows } = itemImportRequestSchema.parse(await req.json());
    const result = await bulkImportItems(rows);
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
