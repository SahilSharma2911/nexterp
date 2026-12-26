import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { departmentFormSchema } from "@/features/departments/schema";
import { createDepartment, listDepartments } from "@/lib/services/departments";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const data = await listDepartments(parseListParams(req.nextUrl.searchParams));
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = departmentFormSchema.parse(await req.json());
    const row = await createDepartment(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
