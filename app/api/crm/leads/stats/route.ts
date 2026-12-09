import { NextResponse } from "next/server";
import { leadStats } from "@/lib/services/crm-leads";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(await leadStats());
}
