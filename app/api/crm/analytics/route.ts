import { NextResponse } from "next/server";
import { crmAnalytics } from "@/lib/services/crm-analytics";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json(await crmAnalytics()); }
