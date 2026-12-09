import { NextResponse } from "next/server";
import { listNotifications, markAllRead } from "@/lib/services/crm-notifications";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json(await listNotifications()); }
export async function PATCH() { await markAllRead(); return NextResponse.json(await listNotifications()); }
