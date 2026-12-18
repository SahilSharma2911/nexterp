import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import {
  canApproveDiscount,
  canAssignDealer,
  canAssignSalesperson,
  canConfigure,
  canRespondToAssignment,
} from "@/lib/crm-access";

export const dynamic = "force-dynamic";

// What the signed-in user may do in CRM — drives which controls the UI shows.
// The server re-checks every action; this is presentation only.
export async function GET() {
  try {
    const s = await getCrmScope();
    return NextResponse.json({
      userId: s.userId,
      level: s.level,
      crmRole: s.crmRole,
      dealerId: s.dealerId,
      canConfigure: canConfigure(s),
      canAssignDealer: canAssignDealer(s),
      canAssignSalesperson: canAssignSalesperson(s),
      canRespond: canRespondToAssignment(s),
      canApproveDiscount: canApproveDiscount(s),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
