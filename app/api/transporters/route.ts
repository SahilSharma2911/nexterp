import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { transporterSchema } from "@/modules/dms/transporters/schema";
import { createTransporter, listTransporters } from "@/lib/services/transporters";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await listTransporters());
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "dms"))
      return NextResponse.json({ message: "Not allowed" }, { status: 403 });
    const values = transporterSchema.parse(await req.json());
    const t = await createTransporter(values);
    return NextResponse.json(t);
  } catch (e) {
    return errorResponse(e);
  }
}
