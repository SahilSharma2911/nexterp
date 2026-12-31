import { NextResponse } from "next/server";
import { transporterOptions } from "@/lib/services/transporters";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await transporterOptions());
}
