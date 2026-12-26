import { NextResponse, type NextRequest } from "next/server";
import { AREA_VALUES, type Area } from "@/lib/permissions";
import { approverLabelForArea } from "@/lib/services/rbac";

export const dynamic = "force-dynamic";

// Human "who can approve" label for an area, in access-level words — derived
// live from the Role Access matrix. Powers UI labels (toasts, notices).
export async function GET(req: NextRequest) {
  const area = req.nextUrl.searchParams.get("area") as Area | null;
  if (!area || !AREA_VALUES.includes(area))
    return NextResponse.json({ label: "an approver" });
  return NextResponse.json({ label: await approverLabelForArea(area) });
}
