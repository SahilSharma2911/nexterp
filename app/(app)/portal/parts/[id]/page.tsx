import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Wrench,
  Car,
  FileText,
  Umbrella,
  ShieldCheck,
  Hash,
  Factory,
  Layers,
  type LucideIcon,
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { getItemById, getItemStock } from "@/lib/services/items";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";

export const dynamic = "force-dynamic";

function Attr({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-0.5 font-medium">{value || "—"}</p>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

export default async function PortalPartDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const item = await getItemById(id);
  if (!item) notFound();

  const stock = await getItemStock(id);
  const available = stock.reduce((s, r) => s + r.available, 0);
  const inStock = available > 0;
  const isProduct = item.operationalType === "FINISHED_GOOD";
  const noun = isProduct ? "vehicle" : "part";

  // Dealers see their buying (dealer) price — never the internal cost. Fall back
  // to the customer MRP, else "on request" until a dealer price is set.
  const dealerPrice = item.dealerPrice > 0 ? item.dealerPrice : null;
  const mrp = item.customerPrice > 0 ? item.customerPrice : null;
  const showPrice = dealerPrice ?? mrp;

  const tracking = item.hasSerialNo && item.hasBatchNo
    ? "Serial / VIN + Batch tracked"
    : item.hasSerialNo
      ? "Serial / VIN tracked"
      : item.hasBatchNo
        ? "Batch tracked"
        : "Standard (no serial/batch)";

  const suppliedAs = [
    item.canBeSparePart && "Spare part",
    item.canBeAccessory && "Accessory",
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-5">
      <Link
        href={isProduct ? "/portal/shop?tab=vehicles" : "/portal/shop?tab=parts"}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to catalogue
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        {/* ── Left: image + buy box ── */}
        <div className="space-y-4">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border bg-gradient-to-br from-muted/60 to-muted/20">
            {item.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.imageUrl}
                alt={item.itemName}
                className="size-full object-cover"
              />
            ) : isProduct ? (
              <Car className="size-24 text-muted-foreground/25" />
            ) : (
              <Wrench className="size-24 text-muted-foreground/25" />
            )}
          </div>

          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-xs text-muted-foreground">
                  {dealerPrice ? "Your price" : mrp ? "Customer price (MRP)" : "Price"}
                </div>
                <div className="text-3xl font-bold tracking-tight tabular-nums">
                  {showPrice != null ? fmtMoney(showPrice) : "On request"}
                </div>
                {dealerPrice && mrp && (
                  <div className="text-xs text-muted-foreground">MRP {fmtMoney(mrp)}</div>
                )}
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                  inStock
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${inStock ? "bg-emerald-500" : "bg-amber-500"}`}
                />
                {inStock ? "In stock" : "Out of stock"}
              </span>
            </div>
            <Button asChild className="mt-4 w-full" size="lg">
              <Link href={`/portal/requests/new?item=${item.id}`}>
                <Plus className="size-4" /> Request this {noun}
              </Link>
            </Button>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {inStock
                ? "Available to request from Seeka"
                : "Out of stock — you can still raise a request"}
            </p>
          </div>
        </div>

        {/* ── Right: info ── */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {item.itemGroup && <Badge variant="secondary">{item.itemGroup}</Badge>}
              {item.brand && <Badge variant="outline">{item.brand}</Badge>}
              {isProduct && (
                <Badge variant="outline">
                  {item.rtoRequired ? "RTO registration required" : "Non-RTO"}
                </Badge>
              )}
              {item.hasVariants && <Badge variant="outline">Has variants</Badge>}
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{item.itemName}</h1>
            <p className="font-mono text-xs text-muted-foreground">{item.itemCode}</p>
            {item.description && (
              <p className="pt-1 text-sm text-muted-foreground">{item.description}</p>
            )}
          </div>

          {/* Attributes */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Details</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
              <Attr label="Category" value={item.itemGroup} />
              <Attr label="Brand" value={item.brand} />
              {item.manufacturer && <Attr label="Manufacturer" value={item.manufacturer} />}
              {isProduct && <Attr label="Model number" value={item.modelNo} />}
              <Attr label="Unit" value={item.stockUom} />
              {item.taxCode && <Attr label="HSN / tax code" value={item.taxCode} />}
              {isProduct && (
                <Attr
                  label="Registration"
                  value={item.rtoRequired ? "RTO required" : "Non-RTO"}
                />
              )}
              <Attr label="Tracking" value={tracking} />
              {item.hasBatchNo && item.shelfLifeDays != null && (
                <Attr label="Shelf life" value={`${item.shelfLifeDays} days`} />
              )}
              {suppliedAs.length > 0 && (
                <Attr label="Supplied as" value={suppliedAs.join(", ")} />
              )}
            </CardContent>
          </Card>

          {/* Registration, insurance & warranty (vehicles) */}
          {isProduct && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Registration, insurance &amp; warranty
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-3">
                <InfoRow
                  icon={FileText}
                  label="Registration"
                  value={
                    item.rtoRequired
                      ? "RTO registration required"
                      : "Non-RTO — no registration"
                  }
                />
                <InfoRow
                  icon={Umbrella}
                  label="Insurance"
                  value="Arranged per unit at delivery"
                />
                <InfoRow
                  icon={ShieldCheck}
                  label="Warranty"
                  value="Certificate issued at delivery"
                />
              </CardContent>
            </Card>
          )}

          {/* Specifications */}
          {item.specifications.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Specifications</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
                {item.specifications.map((s, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-3 border-b py-2.5 text-sm last:border-0"
                  >
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="text-right font-medium">{s.value}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Variant options (template items) */}
          {item.variantAttributes.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Available variants</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {item.variantAttributes.map((a, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">{a.attribute}:</span>
                    {a.values.split(",").map((v, j) => (
                      <Badge key={j} variant="secondary">
                        {v.trim()}
                      </Badge>
                    ))}
                  </div>
                ))}
                {item.variants.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.variants.map((v) => (
                      <Link
                        key={v.id}
                        href={`/portal/parts/${v.id}`}
                        className="rounded-md border px-2 py-1 text-xs hover:bg-accent"
                      >
                        {v.itemName}
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Compatible vehicles (for a part associated to finished products) */}
          {!isProduct && item.associatedProducts.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Layers className="size-4 text-muted-foreground" /> Fits these vehicles
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {item.associatedProducts.map((p) => (
                  <Link
                    key={p.id}
                    href={`/portal/parts/${p.id}`}
                    className="rounded-md border px-2.5 py-1 text-xs hover:bg-accent"
                  >
                    {p.itemName}
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Alternate units of measure */}
          {item.itemUoms.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Order units</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
                {item.itemUoms.map((u, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-3 border-b py-2.5 text-sm last:border-0"
                  >
                    <span className="text-muted-foreground">
                      1 {u.uom}
                    </span>
                    <span className="font-medium">
                      = {u.conversionFactor} {item.stockUom}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Identifiers */}
          {(item.barcode || item.modelNo) && (
            <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
              {item.modelNo && (
                <span className="inline-flex items-center gap-1.5">
                  <Factory className="size-3.5" /> Model {item.modelNo}
                </span>
              )}
              {item.barcode && (
                <span className="inline-flex items-center gap-1.5">
                  <Hash className="size-3.5" /> {item.barcode}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
