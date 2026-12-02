import { prisma } from "@/lib/prisma";
import type {
  FinishedUnit,
  GenealogyRow,
  RecordGenealogyValues,
} from "@/features/genealogy/schema";

// Serial genealogy (PRD §13.3): links installed component serials to the finished
// unit (VIN) they went into, captured at work-order completion. Marks each
// installed component serial INSTALLED so it can't also be sold/issued elsewhere.

async function toRows(
  rows: {
    id: string;
    workOrderId: string | null;
    finishedItemId: string;
    finishedSerial: string;
    componentItemId: string;
    componentSerial: string;
    installedAt: Date;
    byUser: string | null;
  }[],
): Promise<GenealogyRow[]> {
  const itemIds = Array.from(new Set(rows.map((r) => r.componentItemId)));
  const items = itemIds.length
    ? await prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, itemCode: true, itemName: true },
      })
    : [];
  const byItem = new Map(items.map((i) => [i.id, i]));

  // current status of each component serial
  const serialKeys = rows.map((r) => ({
    itemId: r.componentItemId,
    serialNo: r.componentSerial,
  }));
  const serials = serialKeys.length
    ? await prisma.serialNo.findMany({
        where: { OR: serialKeys },
        select: { itemId: true, serialNo: true, status: true },
      })
    : [];
  const statusOf = new Map(
    serials.map((s) => [`${s.itemId}:${s.serialNo}`, s.status]),
  );

  return rows.map((r) => ({
    id: r.id,
    workOrderId: r.workOrderId,
    finishedItemId: r.finishedItemId,
    finishedSerial: r.finishedSerial,
    componentItemId: r.componentItemId,
    componentItemCode: byItem.get(r.componentItemId)?.itemCode ?? "—",
    componentItemName: byItem.get(r.componentItemId)?.itemName ?? "Item",
    componentSerial: r.componentSerial,
    componentStatus:
      statusOf.get(`${r.componentItemId}:${r.componentSerial}`) ?? "INSTALLED",
    installedAt: r.installedAt.toISOString(),
    byUser: r.byUser,
  }));
}

export async function recordWorkOrderGenealogy(
  workOrderId: string,
  values: RecordGenealogyValues,
  by?: string | null,
) {
  const wo = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    select: { id: true, productionItemId: true },
  });
  if (!wo) throw new Error("Work order not found");
  const finishedItemId = wo.productionItemId;
  const finishedSerial = values.finishedSerial.trim();

  await prisma.$transaction(async (tx) => {
    for (const c of values.components) {
      const serial = c.serial.trim();
      const sn = await tx.serialNo.findUnique({
        where: { itemId_serialNo: { itemId: c.itemId, serialNo: serial } },
      });
      if (!sn)
        throw new Error(
          `Component serial ${serial} isn't registered in stock for the selected item.`,
        );
      if (sn.status === "INSTALLED")
        throw new Error(`Component serial ${serial} is already installed.`);
      if (sn.status === "DELIVERED" || sn.status === "SCRAPPED")
        throw new Error(
          `Component serial ${serial} is ${sn.status.toLowerCase()} and can't be installed.`,
        );

      // guard against double-install (also enforced by the unique index)
      const existing = await tx.serialGenealogy.findUnique({
        where: {
          componentItemId_componentSerial: {
            componentItemId: c.itemId,
            componentSerial: serial,
          },
        },
      });
      if (existing)
        throw new Error(`Component serial ${serial} is already in a genealogy.`);

      await tx.serialNo.update({
        where: { id: sn.id },
        data: { status: "INSTALLED" },
      });
      await tx.serialGenealogy.create({
        data: {
          workOrderId,
          finishedItemId,
          finishedSerial,
          componentItemId: c.itemId,
          componentSerial: serial,
          byUser: by ?? null,
        },
      });
    }

    // Register the finished unit's serial if that item is serial-tracked.
    const fg = await tx.item.findUnique({
      where: { id: finishedItemId },
      select: { hasSerialNo: true },
    });
    if (fg?.hasSerialNo) {
      const exists = await tx.serialNo.findUnique({
        where: {
          itemId_serialNo: { itemId: finishedItemId, serialNo: finishedSerial },
        },
      });
      if (!exists)
        await tx.serialNo.create({
          data: {
            itemId: finishedItemId,
            serialNo: finishedSerial,
            status: "IN_STOCK",
          },
        });
    }
  });
  return { ok: true };
}

export async function getWorkOrderGenealogy(
  workOrderId: string,
): Promise<FinishedUnit[]> {
  const rows = await toRows(
    await prisma.serialGenealogy.findMany({
      where: { workOrderId },
      orderBy: { installedAt: "asc" },
    }),
  );
  return groupByFinished(rows);
}

export async function getGenealogyByFinished(
  finishedSerial: string,
): Promise<GenealogyRow[]> {
  return toRows(
    await prisma.serialGenealogy.findMany({
      where: { finishedSerial },
      orderBy: { installedAt: "asc" },
    }),
  );
}

export async function getGenealogyByComponent(
  componentSerial: string,
): Promise<GenealogyRow[]> {
  return toRows(
    await prisma.serialGenealogy.findMany({
      where: { componentSerial },
      orderBy: { installedAt: "desc" },
    }),
  );
}

function groupByFinished(rows: GenealogyRow[]): FinishedUnit[] {
  const units: FinishedUnit[] = [];
  for (const r of rows) {
    let u = units.find((x) => x.finishedSerial === r.finishedSerial);
    if (!u) {
      u = { finishedSerial: r.finishedSerial, components: [] };
      units.push(u);
    }
    u.components.push(r);
  }
  return units;
}
