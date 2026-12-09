import { NextResponse, type NextRequest } from "next/server";
import { leadEngagement } from "@/lib/services/crm-engagement";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return NextResponse.json(await leadEngagement(id));
}
