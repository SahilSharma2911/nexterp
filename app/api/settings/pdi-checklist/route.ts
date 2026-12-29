import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { pdiChecklistItemSchema } from "@/features/pdi-checklist/schema";
import {
  createPdiChecklistItem,
  listPdiChecklist,
} from "@/lib/services/pdi-checklist";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await listPdiChecklist());
}

export async function POST(req: NextRequest) {
  try {
    const values = pdiChecklistItemSchema.parse(await req.json());
    return NextResponse.json(await createPdiChecklistItem(values), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
