import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";

// The vehicle models the CRM can offer come from the Seeka platform itself:
// Stock → Products (finished vehicles that are active and sellable). Add or
// retire a model there and every CRM picker follows — staff can't type one in.

export type VehicleModel = { name: string; code: string; imageUrl: string | null };

export async function vehicleModels(): Promise<VehicleModel[]> {
  const items = await prisma.item.findMany({
    where: { operationalType: "FINISHED_GOOD", canSell: true, disabled: false, lifecycleStatus: "ACTIVE" },
    select: { itemName: true, itemCode: true, imageUrl: true },
    orderBy: { itemName: "asc" },
  });
  return items.map((i) => ({ name: i.itemName, code: i.itemCode, imageUrl: i.imageUrl }));
}

/** A model staff pick must be one of the platform's products (website / ad leads may carry their own text). */
export async function assertVehicleModel(name: string | null | undefined): Promise<string | null> {
  const m = name?.trim();
  if (!m) return null;
  const ok = await prisma.item.findFirst({
    where: { itemName: { equals: m, mode: "insensitive" }, operationalType: "FINISHED_GOOD", canSell: true, disabled: false },
    select: { itemName: true },
  });
  if (!ok) throw new HttpError(422, `"${m}" isn't a vehicle in Seeka's product list — pick one from the list.`);
  return ok.itemName;
}
