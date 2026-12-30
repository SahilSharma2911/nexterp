import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { IMPORT_TEMPLATE, importDirectCustomers } from "@/lib/services/crm-direct-customers";

export const dynamic = "force-dynamic";

// CSV import of direct customers. dryRun = check every row and report, change nothing.
const body = z.object({
  csv: z.string().max(1_000_000, "The file is too big — up to 1 MB (about 500 customers)."),
  dryRun: z.boolean(),
  /** Central: the dealership for rows without a dealer_code. */
  dealerId: z.string().uuid().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await importDirectCustomers(s, body.parse(await req.json())));
  } catch (e) {
    return errorResponse(e);
  }
}

/** The template file to fill in. */
export async function GET() {
  return new NextResponse(IMPORT_TEMPLATE, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="customers-template.csv"' },
  });
}
