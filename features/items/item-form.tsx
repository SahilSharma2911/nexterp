"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TileSelect } from "@/components/tile-select";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageUpload } from "@/components/image-upload";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { emptyItem, itemFormSchema, type ItemFormValues } from "./schema";
import { cn } from "@/lib/utils";
import { COMMON_UOMS } from "./uom";
import {
  ITEM_CLASSIFICATIONS,
  COMMON_ITEM_GROUPS,
  SPARE_PART_GROUP,
} from "./item-groups";
import {
  ITEM_LIFECYCLES,
  ITEM_LIFECYCLE_LABELS,
  OPERATIONAL_TYPES,
  OPERATIONAL_TYPE_LABELS,
} from "./governance";
import { HSN_CODES } from "./hsn-codes";
import { useStorageBinOptions } from "@/features/storage-bins/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useCreateItem, useItem, useUpdateItem, useItemOptions } from "./queries";

type FlagName =
  | "isStockItem"
  | "hasSerialNo"
  | "hasBatchNo"
  | "hasVariants"
  | "disabled";

function FlagField({
  form,
  name,
  label,
  description,
}: {
  form: ReturnType<typeof useForm<ItemFormValues>>;
  name: FlagName;
  label: string;
  description: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => {
        const checked = !!field.value;
        return (
          <FormItem className="space-y-0">
            <label
              className={cn(
                "flex cursor-pointer flex-row items-start gap-3 rounded-lg border p-3 transition-colors",
                checked
                  ? "border-primary bg-primary/5"
                  : "bg-muted/60 dark:bg-input/30 hover:border-primary/40",
              )}
            >
              <Checkbox
                className="mt-0.5"
                checked={field.value}
                onCheckedChange={field.onChange}
              />
              <span className="space-y-0.5">
                <span className="block text-sm leading-none font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{description}</span>
              </span>
            </label>
          </FormItem>
        );
      }}
    />
  );
}

function NumberField({
  form,
  name,
  label,
  description,
  step = "0.01",
}: {
  form: ReturnType<typeof useForm<ItemFormValues>>;
  name: "valuationRate" | "salesRate" | "reorderLevel";
  label: string;
  description?: string;
  step?: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              step={step}
              min="0"
              value={field.value}
              onChange={(e) =>
                field.onChange(e.target.value === "" ? 0 : Number(e.target.value))
              }
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function ItemForm({
  itemId,
  defaultGroup,
  // Where to land after save — "/stock/items" or "/stock/products" so editing
  // a product returns to the product detail, not the items list.
  basePath = "/stock/items",
}: {
  itemId?: string;
  defaultGroup?: string;
  basePath?: string;
}) {
  const router = useRouter();
  const isEdit = !!itemId;
  // Products live on their own route (/stock/products) but reuse this form. In
  // product mode the type is locked to "Finished product" — no Part/Product
  // toggle — and the labels read "Product" instead of "Item".
  const productMode = basePath === "/stock/products";
  // Product-level items live on /stock/product-items — a separate catalogue that
  // attaches to a finished Product. The tier is locked to PRODUCT here.
  const productItemMode = basePath === "/stock/product-items";
  const { data: existing, isLoading } = useItem(itemId);
  // Pickers for the product-level item's associations (product-item mode).
  const { data: productOptions = [] } = useItemOptions(
    productItemMode ? "product" : undefined,
  );
  const { data: centralOptions = [] } = useItemOptions(
    productItemMode || productMode ? "central" : undefined,
  );
  // A Product pulls items from BOTH tiers — product-level and central.
  const { data: productLevelOptions = [] } = useItemOptions(
    productMode ? "productLevel" : undefined,
  );
  // Merged pool for the Product's "Associated items" picker, tagged by tier.
  const associableItems = productMode
    ? [
        ...productLevelOptions.map((o) => ({ ...o, tier: "Product-level" })),
        ...centralOptions.map((o) => ({ ...o, tier: "Central" })),
      ]
    : [];
  const { data: bins = [] } = useStorageBinOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const create = useCreateItem();
  const update = useUpdateItem();
  // "New Product" links here as ?type=FINISHED_GOOD so the form opens ready to
  // make a finished product (it's still an Item — same form, keeps every link).
  const typeParam = useSearchParams().get("type");
  const presetType = OPERATIONAL_TYPES.includes(
    typeParam as (typeof OPERATIONAL_TYPES)[number],
  )
    ? (typeParam as ItemFormValues["operationalType"])
    : null;

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    // Client rule: almost every item is a spare part, so new items start with
    // Spare Part ticked (a ?group= link, e.g. from Accessories, overrides it).
    defaultValues: {
      ...emptyItem,
      // Catalogue tier is fixed by the route: product-items are PRODUCT-level.
      itemLevel: productItemMode ? "PRODUCT" : "CENTRAL",
      // A product carries no spare/accessory classification.
      itemGroup: productMode ? "" : (defaultGroup ?? SPARE_PART_GROUP),
      operationalType: productMode
        ? "FINISHED_GOOD"
        : (presetType ?? emptyItem.operationalType),
      // Product route → start with consistent finished-good permissions.
      ...(productMode || presetType === "FINISHED_GOOD"
        ? {
            canBeBomOutput: true,
            canBeBomComponent: false,
            canBeSparePart: false,
            canBeAccessory: false,
            canManufacture: true,
            canConsume: false,
            canSell: true,
          }
        : {}),
    },
  });
  const specs = useFieldArray({ control: form.control, name: "specifications" });
  // "More manufacturing types" expander under the Part/Product toggle.
  const [showMoreTypes, setShowMoreTypes] = useState(false);
  // A finished product has no spare/accessory classification — that's a part
  // sub-type. Used to hide the Classification tiles when Product is chosen.
  const isProduct = form.watch("operationalType") === "FINISHED_GOOD";

  const uoms = useFieldArray({ control: form.control, name: "itemUoms" });
  // Alternate units are rarely needed (most stock is counted in its base
  // unit), so keep the section tucked away unless the item actually uses one.
  const [addUom, setAddUom] = useState(false);
  const showUoms = addUom || uoms.fields.length > 0;
  const attrs = useFieldArray({
    control: form.control,
    name: "variantAttributes",
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        itemCode: existing.itemCode,
        itemName: existing.itemName,
        description: existing.description ?? "",
        itemGroup: existing.itemGroup ?? "",
        operationalType:
          (existing.operationalType as ItemFormValues["operationalType"]) ??
          null,
        manufacturer: existing.manufacturer ?? "",
        modelNo: existing.modelNo ?? "",
        lifecycleStatus:
          existing.lifecycleStatus as ItemFormValues["lifecycleStatus"],
        canPurchase: existing.canPurchase,
        canManufacture: existing.canManufacture,
        canSell: existing.canSell,
        canConsume: existing.canConsume,
        canBeBomComponent: existing.canBeBomComponent,
        canBeBomOutput: existing.canBeBomOutput,
        canBeSparePart: existing.canBeSparePart,
        canBeAccessory: existing.canBeAccessory,
        brand: existing.brand ?? "",
        barcode: existing.barcode ?? "",
        taxCode: existing.taxCode ?? "",
        storageBinId: existing.storageBinId ?? "",
        defaultWarehouseId: existing.defaultWarehouseId ?? "",
        stockUom: existing.stockUom,
        isStockItem: existing.isStockItem,
        hasSerialNo: existing.hasSerialNo,
        hasBatchNo: existing.hasBatchNo,
        valuationRate: existing.valuationRate,
        salesRate: existing.salesRate,
        reorderLevel: existing.reorderLevel,
        imageUrl: existing.imageUrl ?? null,
        disabled: existing.disabled,
        hasVariants: existing.hasVariants,
        itemLevel:
          (existing.itemLevel as ItemFormValues["itemLevel"]) ?? "CENTRAL",
        centralItemId: existing.centralItemId ?? null,
        productIds: existing.productIds ?? [],
        associatedItemIds: existing.associatedItemIds ?? [],
        specifications: existing.specifications,
        variantAttributes: existing.variantAttributes,
        itemUoms: existing.itemUoms,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const hasVariants = form.watch("hasVariants");
  // Traceability is a single choice: None / Batch / Serial (mutually exclusive).
  const tracking = form.watch("hasSerialNo")
    ? "SERIAL"
    : form.watch("hasBatchNo")
      ? "BATCH"
      : "NONE";
  const setTracking = (v: string) => {
    form.setValue("hasSerialNo", v === "SERIAL", { shouldDirty: true });
    form.setValue("hasBatchNo", v === "BATCH", { shouldDirty: true });
    if (v !== "BATCH") form.setValue("shelfLifeDays", null, { shouldDirty: true });
  };
  const isStock = form.watch("isStockItem");
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const pending = create.isPending || update.isPending;

  function onSubmit(values: ItemFormValues) {
    if (isEdit && itemId) {
      update.mutate(
        { id: itemId, values },
        { onSuccess: (r) => router.push(`${basePath}/${r.id}`) },
      );
    } else {
      create.mutate(values, {
        onSuccess: (r) => router.push(`${basePath}/${r.id}`),
      });
    }
  }

  if (isEdit && isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  // The tracking choice (None / Batch / Serial) + its per-mode config. On a NEW
  // item it sits with Opening stock (that's the first receipt); on edit it lives
  // in Inventory & tracking. It's the item's fixed mode — each receipt then makes
  // its own lot / serials.
  const trackingBlock = (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm font-medium">Tracking — how units are barcoded</p>
      <TileSelect
        value={tracking}
        onChange={setTracking}
        columns={3}
        options={[
          { value: "NONE", label: "None", description: "Each unit gets its own barcode." },
          { value: "BATCH", label: "Batch / lot", description: "The whole quantity shares ONE barcode & expiry." },
          { value: "SERIAL", label: "Serial", description: "A unique serial + barcode per unit." },
        ]}
      />

      {isEdit && (
        <p className="text-xs text-muted-foreground">
          You can change this anytime. It only affects{" "}
          <span className="font-medium">future</span> receipts — units already in
          stock keep the barcodes they were given.
        </p>
      )}

      {tracking === "BATCH" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="shelfLifeDays"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Shelf life (days)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 365"
                    value={field.value ?? ""}
                    onChange={(e) =>
                      field.onChange(e.target.value === "" ? null : Number(e.target.value))
                    }
                  />
                </FormControl>
                <FormDescription>
                  Auto-sets a batch&apos;s expiry from its receipt date. Leave blank if
                  lots don&apos;t expire.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="requireExpiry"
            render={({ field }) => (
              <FormItem className="flex flex-row items-start gap-2.5 space-y-0 sm:col-span-2">
                <FormControl>
                  <Checkbox
                    className="mt-0.5"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <span>
                  <span className="text-sm font-medium">Require expiry on receipt</span>
                  <span className="block text-xs text-muted-foreground">
                    Block receiving a lot with no expiry (for perishables). The shelf life
                    above satisfies this automatically.
                  </span>
                </span>
              </FormItem>
            )}
          />
          <p className="text-xs text-muted-foreground sm:col-span-2">
            The batch / lot number is entered per receipt — in Opening stock below, or at
            each Stock Entry (every shipment is a different lot).
          </p>
        </div>
      )}
      {tracking === "SERIAL" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="serialPrefix"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Serial number format</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Defaults to the item code"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                  />
                </FormControl>
                <FormDescription>
                  Prefix for auto-generated serials, e.g. &quot;BAT&quot; → BAT-1, BAT-2.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <p className="self-end pb-2 text-xs text-muted-foreground">
            Serials are entered — or auto-generated — one per unit at receipt; each gets its
            own barcode to print from the entry.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {productItemMode && (
          <Card className="border-primary/30 bg-primary/[0.03]">
            <CardHeader>
              <CardTitle className="text-sm">Product-level item</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 -mb-1 text-xs text-muted-foreground">
                A product-level item can belong to one or more finished Products
                (a part is reused across models) and traces up to a single Central
                item. Both are optional but recommended.
              </div>
              <FormField
                control={form.control}
                name="productIds"
                render={({ field }) => {
                  const selected = field.value ?? [];
                  const remaining = productOptions.filter(
                    (o) => !selected.includes(o.id),
                  );
                  return (
                    <FormItem>
                      <FormLabel>Associated products</FormLabel>
                      <FormControl>
                        <Combobox
                          options={remaining.map((o) => ({
                            value: o.id,
                            label: `${o.itemCode} — ${o.itemName}`,
                          }))}
                          value=""
                          onChange={(v) => v && field.onChange([...selected, v])}
                          placeholder="Add a finished product…"
                          searchPlaceholder="Search products…"
                        />
                      </FormControl>
                      {selected.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {selected.map((id) => {
                            const o = productOptions.find((p) => p.id === id);
                            return (
                              <Badge key={id} variant="secondary" className="gap-1">
                                {o ? `${o.itemCode} — ${o.itemName}` : id}
                                <button
                                  type="button"
                                  onClick={() =>
                                    field.onChange(selected.filter((x) => x !== id))
                                  }
                                  className="ml-0.5 rounded-full hover:bg-muted-foreground/20"
                                >
                                  <X className="size-3" />
                                </button>
                              </Badge>
                            );
                          })}
                        </div>
                      )}
                      <FormDescription>
                        The finished goods this item is part of — add as many as apply.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
              <FormField
                control={form.control}
                name="centralItemId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Central item (master)</FormLabel>
                    <FormControl>
                      <Combobox
                        options={centralOptions.map((o) => ({
                          value: o.id,
                          label: `${o.itemCode} — ${o.itemName}`,
                        }))}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="Trace up to a central item…"
                        searchPlaceholder="Search central items…"
                      />
                    </FormControl>
                    <FormDescription>The master/central catalogue item this derives from.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>
        )}
        {productMode && (
          <Card className="border-primary/30 bg-primary/[0.03]">
            <CardHeader>
              <CardTitle className="text-sm">Associated items</CardTitle>
            </CardHeader>
            <CardContent>
              <FormField
                control={form.control}
                name="associatedItemIds"
                render={({ field }) => {
                  const selected = field.value ?? [];
                  const remaining = associableItems.filter(
                    (o) => !selected.includes(o.id),
                  );
                  return (
                    <FormItem>
                      <FormLabel>Items this product is built from / associated with</FormLabel>
                      <FormControl>
                        <Combobox
                          options={remaining.map((o) => ({
                            value: o.id,
                            label: `${o.itemCode} — ${o.itemName} · ${o.tier}`,
                          }))}
                          value=""
                          onChange={(v) => v && field.onChange([...selected, v])}
                          placeholder="Add a product-level or central item…"
                          searchPlaceholder="Search items…"
                        />
                      </FormControl>
                      {selected.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {selected.map((id) => {
                            const o = associableItems.find((p) => p.id === id);
                            return (
                              <Badge key={id} variant="secondary" className="gap-1">
                                {o ? `${o.itemCode} — ${o.itemName}` : id}
                                {o && (
                                  <span className="rounded bg-background/60 px-1 text-[10px] text-muted-foreground">
                                    {o.tier}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    field.onChange(selected.filter((x) => x !== id))
                                  }
                                  className="ml-0.5 rounded-full hover:bg-muted-foreground/20"
                                >
                                  <X className="size-3" />
                                </button>
                              </Badge>
                            );
                          })}
                        </div>
                      )}
                      <FormDescription>
                        Pull items from either tier — product-level items and
                        central master items — as many as apply.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Basic details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Image</FormLabel>
                  <FormControl>
                    <ImageUpload value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="itemCode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{isProduct ? "Product Code (SKU)" : "Item Code (SKU)"}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        hasVariants
                          ? "e.g. TSHIRT (required for templates)"
                          : "Leave blank to auto-generate"
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {hasVariants
                      ? "Required — it's the prefix for each variant SKU (e.g. TSHIRT → TSHIRT-S-RED)."
                      : "Unique SKU. Leave blank and we'll assign one like ITEM-00042."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="itemName"
              render={({ field }) => (
                <FormItem className="lg:col-span-2">
                  <FormLabel>Item Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Stainless Steel Widget" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="stockUom"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Unit of Measure</FormLabel>
                  <FormControl>
                    <Combobox
                      options={
                        field.value && !COMMON_UOMS.includes(field.value)
                          ? [field.value, ...COMMON_UOMS]
                          : COMMON_UOMS
                      }
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select a unit…"
                      searchPlaceholder="Search units…"
                    />
                  </FormControl>
                  <FormDescription>How it&apos;s counted or sold.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {/* Alternate units sit right under the base unit — same concern. */}
            <div className="sm:col-span-2 lg:col-span-3">
              {!showUoms ? (
                <button
                  type="button"
                  onClick={() => {
                    setAddUom(true);
                    uoms.append({
                      uom: "",
                      conversionFactor: 1,
                      isPurchase: true,
                      isSale: false,
                    });
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-dashed px-4 py-2.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-muted/40"
                >
                  <span>
                    <span className="font-medium">Add an alternate unit</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      optional — only if you buy/sell in a different unit than
                      the base one above (e.g. a Box of 10)
                    </span>
                  </span>
                  <Plus className="size-4 shrink-0 text-muted-foreground" />
                </button>
              ) : (
                <div className="space-y-3 rounded-lg border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">Alternate units</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        uoms.append({
                          uom: "",
                          conversionFactor: 1,
                          isPurchase: true,
                          isSale: false,
                        })
                      }
                    >
                      Add unit
                    </Button>
                  </div>
                  {uoms.fields.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Add a unit (e.g. Box) with how many stock units it equals,
                      so documents in that unit convert to stock automatically.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {uoms.fields.map((row, i) => (
                        <div
                          key={row.id}
                          className="flex flex-wrap items-end gap-2"
                        >
                          <FormField
                            control={form.control}
                            name={`itemUoms.${i}.uom`}
                            render={({ field }) => (
                              <FormItem className="w-32">
                                <FormLabel className="text-xs">Unit</FormLabel>
                                <FormControl>
                                  <Input {...field} placeholder="e.g. Box" />
                                </FormControl>
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`itemUoms.${i}.conversionFactor`}
                            render={({ field }) => (
                              <FormItem className="w-36">
                                <FormLabel className="text-xs">
                                  Stock units per
                                </FormLabel>
                                <FormControl>
                                  <Input
                                    type="number"
                                    step="0.000001"
                                    min="0"
                                    value={field.value}
                                    onChange={(e) =>
                                      field.onChange(Number(e.target.value) || 0)
                                    }
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`itemUoms.${i}.isPurchase`}
                            render={({ field }) => (
                              <FormItem className="flex flex-row items-center gap-1.5 space-y-0 pb-2">
                                <FormControl>
                                  <Checkbox
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                  />
                                </FormControl>
                                <FormLabel className="font-normal">
                                  Purchase
                                </FormLabel>
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`itemUoms.${i}.isSale`}
                            render={({ field }) => (
                              <FormItem className="flex flex-row items-center gap-1.5 space-y-0 pb-2">
                                <FormControl>
                                  <Checkbox
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                  />
                                </FormControl>
                                <FormLabel className="font-normal">
                                  Sale
                                </FormLabel>
                              </FormItem>
                            )}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9"
                            onClick={() => uoms.remove(i)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <FormField
              control={form.control}
              name="brand"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Brand</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="modelNo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Model Number</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. HM-1200" {...field} />
                  </FormControl>
                  <FormDescription>Manufacturer&apos;s model number.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="taxCode"
              render={({ field }) => {
                const current = field.value ?? "";
                const inList = HSN_CODES.some((h) => h.code === current);
                return (
                  <FormItem>
                    <FormLabel>HSN / Tax Code</FormLabel>
                    <FormControl>
                      <Combobox
                        options={[
                          { value: "", label: "— None —" },
                          // keep any existing custom code selectable
                          ...(current && !inList
                            ? [{ value: current, label: current }]
                            : []),
                          ...HSN_CODES.map((h) => ({
                            value: h.code,
                            label: `${h.code} — ${h.description}`,
                          })),
                        ]}
                        value={current}
                        onChange={field.onChange}
                        placeholder="Select an HSN code…"
                        searchPlaceholder="Search code or description…"
                      />
                    </FormControl>
                    <FormDescription>
                      EV codes are listed first.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                );
              }}
            />
            <FormField
              control={form.control}
              name="storageBinId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Storage Bin</FormLabel>
                  <FormControl>
                    <Combobox
                      options={[
                        { value: "", label: "— Unassigned —" },
                        ...bins.map((b) => ({ value: b.id, label: b.label })),
                      ]}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      placeholder="Select a bin…"
                      searchPlaceholder="Search warehouse · rack · bin…"
                      emptyText="No bins — add them under Stock › Bins"
                    />
                  </FormControl>
                  <FormDescription>
                    Physical location (warehouse · rack · bin).
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="defaultWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Default Warehouse</FormLabel>
                  <FormControl>
                    <Combobox
                      options={[
                        { value: "", label: "— None —" },
                        ...warehouses.map((w) => ({
                          value: w.id,
                          label: w.warehouseName,
                        })),
                      ]}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      placeholder="Select a warehouse…"
                      searchPlaceholder="Search warehouses…"
                    />
                  </FormControl>
                  <FormDescription>
                    Default for receipts / issues of this item.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Optional notes…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              {isProduct ? "Product type & permissions" : "Item type & governance"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* The only distinction most people need: is this a Product or a
                Part? (This is the production role — separate from the commercial
                Classification above.) Granular manufacturing roles sit under
                "More", so "Finished product" is one obvious choice, not a long list. */}
            <FormField
              control={form.control}
              name="operationalType"
              render={({ field }) => {
                const isProduct = field.value === "FINISHED_GOOD";
                return (
                  <FormItem>
                    <FormLabel>
                      {isProduct ? "This is a finished product" : "This is a part / material"}
                    </FormLabel>
                    {/* Locked — Parts and Products are separate routes now, so the
                        type is fixed by where you came from (no switching). */}
                    <div className="rounded-lg border bg-muted/30 p-3">
                      <p className="text-sm font-medium">
                        {isProduct ? "Finished product" : "Part / material"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isProduct
                          ? "A complete product you sell / build — managed under Products. It won't show as a spare part, accessory, or a component of another BoM."
                          : "A component, spare or material you stock or use to build. It won't show as a finished product — create those under Products."}
                      </p>
                    </div>
                    {!isProduct && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowMoreTypes((s) => !s)}
                          className="text-xs text-primary hover:underline"
                        >
                          {showMoreTypes ? "Hide" : "More"} manufacturing types
                        </button>
                        {showMoreTypes && (
                          <Select
                            value={field.value ?? "none"}
                            onValueChange={(v) =>
                              field.onChange(v === "none" ? null : v)
                            }
                          >
                            <SelectTrigger className="mt-1 w-full sm:max-w-xs">
                              <SelectValue placeholder="Plain part (unset)" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Plain part (unset)</SelectItem>
                              {OPERATIONAL_TYPES.filter(
                                (t) =>
                                  t !== "SPARE_PART" &&
                                  t !== "ACCESSORY" &&
                                  t !== "FINISHED_GOOD",
                              ).map((t) => (
                                <SelectItem key={t} value={t}>
                                  {OPERATIONAL_TYPE_LABELS[t]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    )}
                    <FormMessage />
                  </FormItem>
                );
              }}
            />

            {/* Classification (Spare Part / Accessory / General) is a PART
                sub-type, so it sits directly under the toggle and only shows
                when "Part / material" is chosen — a finished product can't be
                a spare or accessory, so it's hidden (and cleared) for products. */}
            {!isProduct && (
              <FormField
                control={form.control}
                name="itemGroup"
                render={({ field }) => {
                  // Mutually-exclusive classification; clicking the selected tile
                  // clears it (unclassified). Unknown legacy values show as none.
                  const selected = COMMON_ITEM_GROUPS.includes(field.value ?? "")
                    ? (field.value ?? "")
                    : "";
                  return (
                    <FormItem>
                      <FormLabel>Classification</FormLabel>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {ITEM_CLASSIFICATIONS.map((c) => {
                          const checked = selected === c.value;
                          return (
                            <label
                              key={c.value}
                              className={cn(
                                "flex cursor-pointer flex-row items-start gap-3 rounded-lg border p-3 transition-colors",
                                checked
                                  ? "border-primary bg-primary/5"
                                  : "bg-muted/60 dark:bg-input/30 hover:border-primary/40",
                              )}
                            >
                              <Checkbox
                                className="mt-0.5"
                                checked={checked}
                                onCheckedChange={() =>
                                  field.onChange(checked ? "" : c.value)
                                }
                              />
                              <div className="space-y-0.5">
                                <p className="text-sm leading-none font-medium">
                                  {c.label}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {c.description}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                      <FormDescription>
                        What kind of part this is. Spare Part is ticked by
                        default; Spare Part &amp; Accessory also appear in the
                        Dealership › Parts module.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField
                control={form.control}
                name="manufacturer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Manufacturer</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="lifecycleStatus"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lifecycle</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ITEM_LIFECYCLES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {ITEM_LIFECYCLE_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Pricing</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <NumberField
              form={form}
              name="valuationRate"
              label="Valuation Rate (cost)"
              description="Default cost when no prior stock exists."
            />
            <NumberField
              form={form}
              name="salesRate"
              label="Standard Selling Rate"
              description="Default price on sales documents."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Inventory &amp; tracking</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <FlagField
                form={form}
                name="isStockItem"
                label="Maintain stock"
                description="Track this item in inventory (uncheck for services/fees)."
              />
              <FlagField
                form={form}
                name="hasVariants"
                label="Has variants (template)"
                description="A template that generates child items from attributes."
              />
              <FlagField
                form={form}
                name="disabled"
                label="Disabled"
                description="Hide this item from pickers and new documents."
              />
            </div>

            {/* On a new item the tracking choice moves down to Opening stock. */}
            {isEdit && trackingBlock}

            <div className="sm:max-w-xs">
              <NumberField
                form={form}
                name="reorderLevel"
                label="Reorder Level"
                description="Flag for restock when stock falls below (0 = off)."
                step="0.001"
              />
            </div>
          </CardContent>
        </Card>

        {!isEdit && isStock && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Stock tracking &amp; opening quantity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Choose how this item&apos;s units are barcoded, then (optionally) set the
                quantity you already have — we&apos;ll post it as an opening-stock receipt
                (ledger, bins and barcodes all handled). Leave quantity at 0 to skip and add
                stock later via Stock Entry.
              </p>

              {trackingBlock}

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="openingWarehouseId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Warehouse</FormLabel>
                      <Select value={field.value ?? ""} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Where it's held" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {warehouseOptions.map((w) => (
                            <SelectItem key={w.id} value={w.id}>
                              {w.warehouseName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="openingQty"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Quantity on hand</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0"
                          value={field.value ?? ""}
                          onChange={(e) =>
                            field.onChange(e.target.value === "" ? null : Number(e.target.value))
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="openingRate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cost rate</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Defaults to valuation rate"
                          value={field.value ?? ""}
                          onChange={(e) =>
                            field.onChange(e.target.value === "" ? null : Number(e.target.value))
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Spell out what this quantity becomes, per the tracking mode. */}
              {Number(form.watch("openingQty")) > 0 && (
                <p className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
                  <span className="font-medium">On save:</span>{" "}
                  {tracking === "BATCH"
                    ? `all ${Number(form.watch("openingQty"))} units will share ONE lot barcode.`
                    : tracking === "SERIAL"
                      ? `${Number(form.watch("openingQty"))} serial${Number(form.watch("openingQty")) === 1 ? "" : "s"} will be created — one unique barcode each.`
                      : `each of the ${Number(form.watch("openingQty"))} units gets its own barcode (U-000001, U-000002 …).`}
                </p>
              )}

              {tracking === "BATCH" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="openingBatchNo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Batch / lot no.</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. B-2026-07" {...field} value={field.value ?? ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="openingBatchExpiry"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Expiry (optional)</FormLabel>
                        <FormControl>
                          <Input type="date" value={field.value ?? ""} onChange={field.onChange} />
                        </FormControl>
                        <FormDescription>Blank uses the shelf life above, if set.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
              {tracking === "SERIAL" && (
                <FormField
                  control={form.control}
                  name="openingSerials"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Serial numbers</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={3}
                          placeholder="One per line — or leave blank to auto-generate one per unit"
                          value={field.value ?? ""}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormDescription>
                        Each unit gets its own barcode; print labels later from the stock entry.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Specifications</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => specs.append({ label: "", value: "" })}
            >
              <Plus className="size-4" />
              Add specification
            </Button>
          </CardHeader>
          <CardContent>
            {specs.fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No specifications. Add attributes like Material, Weight, Colour,
                Dimensions…
              </p>
            ) : (
              <div className="space-y-2">
                {specs.fields.map((row, i) => (
                  <div key={row.id} className="flex items-start gap-2">
                    <FormField
                      control={form.control}
                      name={`specifications.${i}.label`}
                      render={({ field }) => (
                        <FormItem className="w-1/3">
                          <FormControl>
                            <Input placeholder="Label (e.g. Material)" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`specifications.${i}.value`}
                      render={({ field }) => (
                        <FormItem className="flex-1">
                          <FormControl>
                            <Input placeholder="Value (e.g. Stainless Steel)" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9"
                      onClick={() => specs.remove(i)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {hasVariants && (
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">Variant attributes</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => attrs.append({ attribute: "", values: "" })}
              >
                <Plus className="size-4" />
                Add attribute
              </Button>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-muted-foreground">
                Define attributes and their comma-separated values (e.g. Voltage
                → 60V, 72V and Ampere → 50A, 60A for a battery). After saving,
                use “Generate Variants” to create the child items for every
                combination. Each variant is its own item with its own code and
                its own barcodes (e.g. <code>BATTERY-60V-60A</code> vs{" "}
                <code>BATTERY-72V-50A</code>), so every variant scans
                distinctly.
              </p>
              {attrs.fields.length === 0 ? (
                <p className="text-sm text-muted-foreground">No attributes yet.</p>
              ) : (
                <div className="space-y-2">
                  {attrs.fields.map((row, i) => (
                    <div key={row.id} className="flex items-start gap-2">
                      <FormField
                        control={form.control}
                        name={`variantAttributes.${i}.attribute`}
                        render={({ field }) => (
                          <FormItem className="w-1/3">
                            <FormControl>
                              <Input placeholder="Attribute (e.g. Size)" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`variantAttributes.${i}.values`}
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormControl>
                              <Input placeholder="Values, comma-separated (S, M, L)" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        onClick={() => attrs.remove(i)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending
              ? "Saving…"
              : isEdit
                ? "Save changes"
                : isProduct
                  ? "Create product"
                  : "Create item"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
