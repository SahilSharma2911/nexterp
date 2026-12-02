import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getGenealogyByFinished } from "@/lib/services/genealogy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Component genealogy for a vehicle — its VIN is the finished-unit serial.
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const v = await prisma.vehicle.findUnique({
    where: { id },
    select: { vin: true },
  });
  if (!v) return NextResponse.json([]);
  const rows = await getGenealogyByFinished(v.vin);
  return NextResponse.json(rows);
}
