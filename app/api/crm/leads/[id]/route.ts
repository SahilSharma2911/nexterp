import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { statusSchema } from "@/modules/crm/leads/schema";
import { getLead, updateLeadStatus } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getLead(id);
  if (!row) return NextResponse.json({ message: "Lead not found" }, { status: 404 });
  return NextResponse.json(row);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = statusSchema.parse(await req.json());
    await updateLeadStatus(id, values);
    return NextResponse.json(await getLead(id));
  } catch (e) {
    return errorResponse(e);
  }
}
