import { NextResponse, type NextRequest } from "next/server";
import { leadSales } from "@/lib/services/crm-sales";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return NextResponse.json(await leadSales(id));
}
