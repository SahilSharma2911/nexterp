import { NextResponse, type NextRequest } from "next/server";
import { customer360 } from "@/lib/services/crm-engagement";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const data = await customer360(id);
  if (!data) return NextResponse.json({ message: "Customer not found" }, { status: 404 });
  return NextResponse.json(data);
}
