import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { recordGenealogySchema } from "@/features/genealogy/schema";
import {
  getWorkOrderGenealogy,
  recordWorkOrderGenealogy,
} from "@/lib/services/genealogy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const rows = await getWorkOrderGenealogy(id);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = recordGenealogySchema.parse(await req.json());
    const session = await getSession();
    const row = await recordWorkOrderGenealogy(id, values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
