// Give every on-hand unit of a countable (non-batch) stock item its own barcoded
// unit record, matching nextSerialNos(): serial = `${prefix}-${6digit}`,
// barcode = `${itemCode}-${serial}`. Idempotent (tops up to on-hand).
import pg from "pg";
const url = process.env.DATABASE_URL.replace(/([?&])sslmode=[^&]*/g, "$1").replace(/[?&]$/, "");
const ssl = /rds\.amazonaws\.com/.test(url) ? { rejectUnauthorized: false } : undefined;
const c = new pg.Client({ connectionString: url, ssl });
await c.connect();
const items = (await c.query(
  `select id, "itemCode", "serialPrefix" from "Item"
   where "isStockItem"=true and "hasBatchNo"=false`
)).rows;
let created = 0, touched = 0;
for (const it of items) {
  const bins = (await c.query(
    `select "warehouseId", "actualQty" from "Bin" where "itemId"=$1 and "actualQty">0`, [it.id]
  )).rows;
  const onHand = bins.reduce((s, b) => s + Number(b.actualQty), 0);
  if (onHand <= 0 || !Number.isInteger(onHand)) continue;
  const existing = (await c.query(
    `select "serialNo" from "SerialNo" where "itemId"=$1 and status='IN_STOCK'`, [it.id]
  )).rows;
  const need = Math.round(onHand) - existing.length;
  if (need <= 0) continue;
  // next sequence number
  let maxSeq = 0;
  for (const s of existing) { const m = /(\d+)$/.exec(s.serialNo); if (m) maxSeq = Math.max(maxSeq, +m[1]); }
  const prefix = (it.serialPrefix || "U").trim();
  // put new units in the warehouse holding the most stock
  const wh = bins.sort((a, b) => Number(b.actualQty) - Number(a.actualQty))[0].warehouseId;
  for (let k = 1; k <= need; k++) {
    const serial = `${prefix}-${String(maxSeq + k).padStart(6, "0")}`;
    const barcode = `${it.itemCode}-${serial}`;
    await c.query(
      `insert into "SerialNo" (id,"serialNo","itemId","warehouseId",barcode,status,"inVoucherType","inVoucherNo","createdAt","updatedAt")
       values (gen_random_uuid(),$1,$2,$3,$4,'IN_STOCK','Opening','BACKFILL',now(),now())
       on conflict ("itemId","serialNo") do nothing`,
      [serial, it.id, wh, barcode]
    );
    created++;
  }
  touched++;
}
console.log(`✓ backfilled ${created} unit barcode(s) across ${touched} item(s)`);
await c.end();
