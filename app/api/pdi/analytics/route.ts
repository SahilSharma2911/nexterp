import { NextResponse } from "next/server";
import { getPdiAnalytics } from "@/lib/services/pdi";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getPdiAnalytics();
  return NextResponse.json(data);
}
