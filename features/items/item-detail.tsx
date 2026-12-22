"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Boxes,
  CheckCircle2,
  Lock,
  PackagePlus,
  Pencil,
  Printer,
  ScanLine,
  ShoppingCart,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Barcode } from "@/components/barcode";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { useCanWrite } from "@/components/session-context";
import { fmtMoney, fmtDateTime, fmtQty } from "@/lib/format";
import { ITEM_LIFECYCLE_LABELS, type ItemLifecycle } from "./governance";
import { ItemBatches } from "@/features/batches/item-batches";
import { ItemSerials } from "@/features/serials/item-serials";
import { ItemStock } from "./item-stock";
import { ItemVehicleUnits } from "./item-vehicle-units";
import { ItemInventoryPanel } from "./item-inventory-panel";
import { ItemMovements } from "./item-movements";
import { ItemStorage } from "./item-storage";
import { ProductComponentsPanel } from "./product-components-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseAsString, useQueryState } from "nuqs";
import { ItemPhoto } from "./item-photo";
import { ItemArt } from "@/components/item-art";
import { UNCLASSIFIED_LABEL } from "./item-groups";
import { hsnLabel } from "./hsn-codes";
import {
  useDeleteItem,
  useGenerateVariants,
  useItem,
  useItemInventory,
} from "./queries";

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

export function ItemDetail({
  itemId,
  // Section this detail renders under — "/stock/items" or "/stock/products".
  // Keeps the breadcrumb + self-links (edit, tabs, delete) in the right section
  // while reusing the exact same UI for both.
  basePath = "/stock/items",
}: {
  itemId: string;
  basePath?: string;
}) {
  const router = useRouter();
  const canWrite = useCanWrite("stock");
  const { data: it, isLoading } = useItem(itemId);
  const { data: inv } = useItemInventory(itemId);
  const del = useDeleteItem();
  const gen = useGenerateVariants();
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Tab lives in the URL so links can open e.g. ?tab=movements directly.
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsString.withDefault("overview").withOptions({ clearOnDefault: true }),
  );

  if (isLoading || !it) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={it.itemCode}
        subtitle={it.itemName}
        actions={
          <div className="flex items-center gap-2">
            {it.hasVariants && <Badge variant="outline">Template</Badge>}
            {it.variantOfId && <Badge variant="outline">Variant</Badge>}
            {it.disabled && <Badge variant="secondary">Disabled</Badge>}
            <Button asChild variant="outline">
              <Link href={`${basePath}/${it.id}/label`}>
                <Printer className="size-4" />
                Print labels
              </Link>
            </Button>
            {canWrite && (
              <>
                {it.isStockItem && !it.hasVariants && (
                  <Button asChild>
                    <Link href={`/stock/stock-entry/new?itemId=${it.id}`}>
                      <PackagePlus className="size-4" />
                      Add stock
                    </Link>
                  </Button>
                )}
                {it.hasVariants && (
                  <Button
                    variant="outline"
                    disabled={gen.isPending}
                    onClick={() => gen.mutate(it.id)}
                  >
                    <Sparkles className="size-4" />
                    {gen.isPending ? "Generating…" : "Generate Variants"}
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link href={`${basePath}/${it.id}/edit`}>
                    <Pencil className="size-4" />
                    Edit
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              </>
            )}
          </div>
        }
      />

      <Card>
        <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          {canWrite ? (
            <ItemPhoto
              itemId={it.id}
              imageUrl={it.imageUrl}
              name={it.itemName}
              group={it.itemGroup}
            />
          ) : (
            <div className="relative flex h-44 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted sm:size-44">
              {it.imageUrl ? (
                <Image
                  src={it.imageUrl}
                  alt={it.itemName}
                  fill
                  sizes="176px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <ItemArt name={it.itemName} group={it.itemGroup} className="p-8" />
              )}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted-foreground">
              {it.itemCode}
            </p>
            <p className="text-lg font-semibold">{it.itemName}</p>
            {it.brand && (
              <p className="text-sm text-muted-foreground">{it.brand}</p>
            )}
            {it.description && (
              <p className="mt-1 text-sm text-muted-foreground">
                {it.description}
              </p>
            )}
          </div>
          {it.isStockItem && inv && (
            <div className="flex gap-6 sm:ml-auto sm:pr-2">
              <div className="text-right">
                <p className="text-xs text-muted-foreground">In stock</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {fmtQty(inv.physical)}
                </p>
                <p className="text-xs text-muted-foreground">{it.stockUom}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Available</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {fmtQty(inv.available)}
                </p>
                <p className="text-xs text-muted-foreground">
                  free to allocate
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          {it.isStockItem && <TabsTrigger value="inventory">Inventory</TabsTrigger>}
          {it.isStockItem && <TabsTrigger value="movements">Stock movements</TabsTrigger>}
          {it.hasBatchNo && <TabsTrigger value="batches">Batches</TabsTrigger>}
          {(it.hasSerialNo || (it.isStockItem && !it.hasBatchNo)) && (
            <TabsTrigger value="serials">
              {it.hasSerialNo ? "Serial numbers" : "Units & barcodes"}
            </TabsTrigger>
          )}
          {it.operationalType === "FINISHED_GOOD" && (
            <TabsTrigger value="units">Vehicle units</TabsTrigger>
          )}
          <TabsTrigger value="storage">Storage</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          {it.isStockItem && inv && (
            <StatCards
              items={
                [
                  {
                    label: "In stock",
                    value: fmtQty(inv.physical),
                    icon: Boxes,
                    sub: `${it.stockUom} on hand`,
                    href: `${basePath}/${it.id}?tab=inventory`,
                  },
                  {
                    label: "Available",
                    value: fmtQty(inv.available),
                    icon: CheckCircle2,
                    tone: inv.available > 0 ? "positive" : "negative",
                    sub: "free to allocate",
                    href: `${basePath}/${it.id}?tab=inventory`,
                  },
                  {
                    label: "Allocated / held",
                    value: fmtQty(inv.reserved + inv.held),
                    icon: Lock,
                    sub:
                      inv.held > 0
                        ? `${fmtQty(inv.reserved)} reserved · ${fmtQty(inv.held)} held`
                        : "for orders / production",
                    href: `${basePath}/${it.id}?tab=inventory`,
                  },
                  {
                    label: "Pending purchase",
                    value: fmtQty(inv.pendingPurchase),
                    icon: ShoppingCart,
                    sub: `projected ${fmtQty(inv.projected)}`,
                    href: "/buying/purchase-order",
                  },
                  {
                    label: "Stock value (est.)",
                    value: fmtMoney(inv.stockValue),
                    icon: Wallet,
                    sub: "on-hand × valuation rate",
                  },
                ] as StatItem[]
              }
            />
          )}

          {it.isStockItem && inv && (
            <div className="grid gap-4 lg:grid-cols-2">
              <CategoryBarChart
                title="Stock composition"
                data={[
                  { name: "Available", value: inv.available },
                  { name: "Allocated", value: inv.reserved },
                  { name: "Held / damaged", value: inv.held },
                ]}
                colors={["#10b981", "#f59e0b", "#94a3b8"]}
                valueFormatter={fmtQty}
                emptyMessage="No stock on hand yet."
                hrefFor={() => `${basePath}/${it.id}?tab=inventory`}
              />
              <CategoryBarChart
                title="Lifetime movement"
                data={[
                  {
                    name: "Received",
                    value:
                      inv.flows.purchaseReceived +
                      inv.flows.directReceived +
                      inv.flows.openingStock,
                  },
                  { name: "Produced", value: inv.flows.produced },
                  {
                    name: "Sold",
                    value:
                      inv.flows.soldToDealers +
                      inv.flows.soldToCustomers +
                      inv.flows.vehicleDeliveries,
                  },
                  {
                    name: "Consumed",
                    value: inv.flows.consumedInManufacturing,
                  },
                  { name: "Used in service", value: inv.flows.usedInService },
                  { name: "Written off", value: inv.flows.writtenOff },
                ].filter((d) => d.value > 0)}
                valueFormatter={fmtQty}
                emptyMessage="No movements yet."
                hrefFor={() => `${basePath}/${it.id}?tab=movements`}
              />
            </div>
          )}
          <Card>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Meta label="Unit of Measure" value={it.stockUom} />
              <Meta label="Classification" value={it.itemGroup ?? UNCLASSIFIED_LABEL} />
              <Meta label="Brand" value={it.brand ?? "—"} />
              <Meta label="Manufacturer" value={it.manufacturer ?? "—"} />
              <Meta label="Model Number" value={it.modelNo ?? "—"} />
              <Meta
                label="Status"
                value={
                  it.disabled
                    ? "Disabled"
                    : (ITEM_LIFECYCLE_LABELS[it.lifecycleStatus as ItemLifecycle] ??
                      it.lifecycleStatus)
                }
              />
              <Meta label="HSN / Tax Code" value={hsnLabel(it.taxCode) || "—"} />
              <Meta label="Storage Bin" value={it.storageLocation ?? "—"} />
              <Meta label="Default Warehouse" value={it.defaultWarehouseName ?? "—"} />
              <Meta label="Valuation Rate (cost)" value={fmtMoney(it.valuationRate)} />
              <Meta label="Standard Selling Rate" value={fmtMoney(it.salesRate)} />
              <Meta label="Reorder Level" value={it.reorderLevel || "—"} />
              <Meta label="Maintain Stock" value={it.isStockItem ? "Yes" : "No"} />
              <Meta label="Serial No." value={it.hasSerialNo ? "Yes" : "No"} />
              <Meta label="Batch No." value={it.hasBatchNo ? "Yes" : "No"} />
              {it.variantOfId && (
                <Meta
                  label="Variant of"
                  value={
                    <Link
                      href={`/stock/items/${it.variantOfId}`}
                      className="text-primary hover:underline"
                    >
                      {it.variantOfCode} — {it.variantOfName}
                    </Link>
                  }
                />
              )}
              {it.description && (
                <div className="sm:col-span-2 lg:col-span-4">
                  <Meta label="Description" value={it.description} />
                </div>
              )}
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-x-6 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                <span>Created {fmtDateTime(it.createdAt)}</span>
                {it.createdBy && <span>by {it.createdBy}</span>}
              </div>
            </CardContent>
          </Card>

          {/* Catalogue-tier associations: a product-level item's products +
              central master, or a product's associated items (both tiers). */}
          {it.itemLevel === "PRODUCT" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Catalogue associations</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                    Central master
                  </div>
                  {it.centralItemId ? (
                    <Link
                      href={`/stock/items/${it.centralItemId}`}
                      className="text-sm text-primary hover:underline"
                    >
                      {it.centralItemCode} — {it.centralItemName}
                    </Link>
                  ) : (
                    <p className="text-sm text-muted-foreground">Not linked to a central item.</p>
                  )}
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                    Associated products ({it.associatedProducts.length})
                  </div>
                  {it.associatedProducts.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Not associated with any product yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {it.associatedProducts.map((p) => (
                        <Link key={p.id} href={`/stock/products/${p.id}`}>
                          <Badge variant="secondary" className="hover:bg-secondary/70">
                            {p.itemCode} — {p.itemName}
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {it.operationalType === "FINISHED_GOOD" && it.associatedItems.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Associated items ({it.associatedItems.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {it.associatedItems.map((a) => (
                  <Link
                    key={a.id}
                    href={`${a.itemLevel === "PRODUCT" ? "/stock/product-items" : "/stock/items"}/${a.id}`}
                  >
                    <Badge variant="secondary" className="gap-1 hover:bg-secondary/70">
                      {a.itemCode} — {a.itemName}
                      <span className="rounded bg-background/60 px-1 text-[10px] text-muted-foreground">
                        {a.itemLevel === "PRODUCT" ? "Product-level" : "Central"}
                      </span>
                    </Badge>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {/* A product's associated component items — defined here, separate
              from the BoM, and used to pre-fill a new BoM. */}
          {it.operationalType === "FINISHED_GOOD" && (
            <ProductComponentsPanel itemId={it.id} />
          )}

          {/* Every item is scannable: use the custom barcode if set, otherwise
              encode the item code (which is always present & unique). */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ScanLine className="size-4 text-muted-foreground" />
                Barcode
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-2">
              <Barcode value={it.barcode || it.itemCode} height={64} />
              <p className="text-xs text-muted-foreground">
                Encoded from the item code ({it.barcode || it.itemCode}).
              </p>
            </CardContent>
          </Card>

          {it.specifications.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Specifications</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <tbody>
                    {it.specifications.map((s, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="w-1/3 p-3 font-medium text-muted-foreground">
                          {s.label}
                        </td>
                        <td className="p-3">{s.value || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {it.hasVariants && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Variant attributes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {it.variantAttributes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No attributes defined yet — edit this item to add them.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {it.variantAttributes.map((a, i) => (
                      <div key={i} className="rounded-lg border px-3 py-2 text-sm">
                        <span className="font-medium">{a.attribute}:</span>{" "}
                        <span className="text-muted-foreground">{a.values}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <Boxes className="size-4" />
                    Variants ({it.variants.length})
                  </p>
                  {it.variants.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      None yet. Use “Generate Variants” to create them.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {it.variants.map((v) => (
                        <Link
                          key={v.id}
                          href={`/stock/items/${v.id}`}
                          className="rounded-md border px-3 py-1.5 font-mono text-xs text-primary hover:bg-accent"
                        >
                          {v.itemCode}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {it.isStockItem && (
          <TabsContent value="inventory" className="space-y-6">
            <ItemInventoryPanel itemId={it.id} uom={it.stockUom} />
            <ItemStock itemId={it.id} />
          </TabsContent>
        )}
        {it.isStockItem && (
          <TabsContent value="movements">
            <ItemMovements itemId={it.id} />
          </TabsContent>
        )}
        {it.hasBatchNo && (
          <TabsContent value="batches">
            <ItemBatches itemId={it.id} basePath={basePath} />
          </TabsContent>
        )}
        {(it.hasSerialNo || (it.isStockItem && !it.hasBatchNo)) && (
          <TabsContent value="serials">
            <ItemSerials
              itemId={it.id}
              serialTracked={it.hasSerialNo}
              basePath={basePath}
            />
          </TabsContent>
        )}
        {it.operationalType === "FINISHED_GOOD" && (
          <TabsContent value="units">
            <ItemVehicleUnits itemId={it.id} basePath={basePath} />
          </TabsContent>
        )}
        <TabsContent value="storage">
          <ItemStorage item={it} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={<>Delete {it.itemCode}?</>}
        description={<>This permanently removes “{it.itemName}”. This action cannot be
              undone.</>}
        onConfirm={async () => {
          await del.mutateAsync(it.id);
          router.push(basePath);
        }}
      />
    </div>
  );
}
