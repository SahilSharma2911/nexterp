import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import {
  createPortalCustomer,
  searchCustomersGlobal,
} from "@/lib/services/portal-customers";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name is required"),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().optional().nullable(),
  pan: z.string().trim().optional().nullable(),
  aadhaar: z.string().trim().optional().nullable(),
  addressLine1: z.string().trim().optional().nullable(),
  addressLine2: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  state: z.string().trim().optional().nullable(),
  postalCode: z.string().trim().optional().nullable(),
});

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session?.dealerId)
    return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
  const q = req.nextUrl.searchParams.get("q") ?? "";
  return NextResponse.json(await searchCustomersGlobal(q));
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const values = createSchema.parse(await req.json());
    return NextResponse.json(await createPortalCustomer(session.dealerId, values), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
