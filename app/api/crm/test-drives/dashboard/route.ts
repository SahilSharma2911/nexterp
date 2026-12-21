import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { testDriveDashboard } from "@/lib/services/crm-dashboards";

export const dynamic = "force-dynamic";

// Test drive & follow-up dashboard: conversion funnel, upcoming drives,
// follow-ups due and recent customer messages.
export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await testDriveDashboard(s, { days: Number(req.nextUrl.searchParams.get("days")) || null }));
  } catch (e) {
    return errorResponse(e);
  }
}
