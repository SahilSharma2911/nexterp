import { NextResponse } from "next/server";
import { warrantyPlanOptions } from "@/lib/services/warranty-plans";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await warrantyPlanOptions());
}
