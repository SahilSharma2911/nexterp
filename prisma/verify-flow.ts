/** Read-only walkthrough: exercises every service the new pages call, so we can
 * confirm each screen will render real, connected data (no dead ends). */
import { prisma } from "../lib/prisma";
import {
  listRequisitions,
  getRequisition,
} from "../lib/services/purchase-requisition";
import { listBuildRequests } from "../lib/services/allocation";
import { getFinishedGoods } from "../lib/services/finished-goods";
import { getWorkOrder } from "../lib/services/work-order";
import { getWorkOrderGenealogy } from "../lib/services/genealogy";
import { getBomDashboard } from "../lib/services/bom";

async function main() {
  const line = (s: string) => console.log(s);

  line("── Buying › Purchase Requisition ──────────────");
  const reqs = await listRequisitions();
  for (const r of reqs)
    line(`  ${r.name}  status=${r.status}  for=${r.bomName}  items=${r.itemCount}  by=${r.createdBy}`);
  if (reqs[0]) {
    const d = await getRequisition(reqs[0].id);
    for (const it of d!.items)
      line(`     • ${it.itemCode} ${it.itemName}  qty=${it.qty} ${it.uom}  est=${it.estAmount}`);
  }

  line("\n── Manufacturing › Build Requests ─────────────");
  const builds = await listBuildRequests();
  for (const b of builds)
    line(`  ${b.name}  ${b.dealer} (${b.dealerType})  ${b.model}/${b.variant}  short=${b.shortfall}  prio=${b.priority}`);

  line("\n── Manufacturing › Finished Goods ─────────────");
  const fg = await getFinishedGoods();
  for (const p of fg)
    line(`  ${p.itemCode} ${p.itemName}  ₹${p.salesRate}  available=${p.totalAvailable}  [${p.warehouses.map((w) => `${w.name}:${w.available}`).join(", ")}]`);

  line("\n── Manufacturing › Work Order (QC) ────────────");
  const scooter = await prisma.item.findUnique({ where: { itemCode: "DEMO-SCOOTER" } });
  const wo = scooter
    ? await prisma.workOrder.findFirst({ where: { productionItemId: scooter.id }, orderBy: { createdAt: "desc" } })
    : null;
  if (wo) {
    const w = await getWorkOrder(wo.id);
    line(`  ${w!.name}  produced=${w!.producedQty}/${w!.qty}  rejected(QC)=${w!.rejectedQty}  status=${w!.status}`);
    const g = await getWorkOrderGenealogy(wo.id);
    for (const u of g)
      line(`     VIN ${u.finishedSerial} ← ${u.components.map((c) => `${c.componentItemCode}:${c.componentSerial}`).join(", ")}`);
  }

  line("\n── Manufacturing › BOM dashboard ──────────────");
  const bd = await getBomDashboard();
  line(`  total=${bd.totalBoms} approved=${bd.approvedBoms} avgCost=${bd.avgBomCost} shortage=${bd.shortageComponents} utilisation=${bd.bomUtilizationPct}%`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
