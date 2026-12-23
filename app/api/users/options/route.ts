import { NextResponse } from "next/server";
import { userOptions } from "@/lib/services/users";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await userOptions());
}
