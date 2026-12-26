import { NextResponse } from "next/server";
import { departmentOptions } from "@/lib/services/departments";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await departmentOptions());
}
