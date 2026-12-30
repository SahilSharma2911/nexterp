import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { REGISTRATION_STATUSES } from "@/modules/dms/vehicles/schema";
import { portalUpdateVehicleIdentity } from "@/lib/services/portal-vehicle";

export const dynamic = "force-dynamic";

const optStr = z.string().trim().optional().nullable();

const identitySchema = z.object({
  color: optStr,
  chassisNo: optStr,
  keyNo: optStr,
  motorSerial: optStr,
  controllerSerial: optStr,
  inverterSerial: optStr,
  batterySerial: optStr,
  bmsSerial: optStr,
  chargerSerial: optStr,
  batterySoH: z.coerce.number().min(0).max(100).optional().nullable(),
  registrationNo: optStr,
  registrationStatus: z.enum(REGISTRATION_STATUSES).optional().nullable(),
  rtoOffice: optStr,
  registeredAt: optStr,
  insurer: optStr,
  insurancePolicyNo: optStr,
  insuranceValidTill: optStr,
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const values = identitySchema.parse(await req.json());
    await portalUpdateVehicleIdentity(session.dealerId, id, values, session.name);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
