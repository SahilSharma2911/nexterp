import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { bulkBomRequestSchema } from "@/features/bom/bulk-schema";
import { bulkCreateBoms } from "@/lib/services/bom";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { rows } = bulkBomRequestSchema.parse(await req.json());
    const result = await bulkCreateBoms(rows);
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
