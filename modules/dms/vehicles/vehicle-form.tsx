"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageUpload } from "@/components/image-upload";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useItemOptions } from "@/features/items/queries";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import {
  emptyVehicle,
  vehicleFormSchema,
  type VehicleFormValues,
} from "./schema";
import { useCreateVehicle, useUpdateVehicle, useVehicle } from "./queries";

function numChange(onChange: (v: number | null) => void, allowNull = false) {
  return (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value === "") onChange(allowNull ? null : 0);
    else onChange(Number(e.target.value));
  };
}

export function VehicleForm({
  vehicleId,
  presetItemId,
}: {
  vehicleId?: string;
  presetItemId?: string;
}) {
  const router = useRouter();
  const isEdit = !!vehicleId;
  // When launched from a catalog model ("Add unit"), the item is fixed and the
  // form is a VIN-only quick-add — everything else is optional, fill-later.
  const lockedToItem = !isEdit && !!presetItemId;
  const [showDetails, setShowDetails] = useState(false);
  // Show the full field set unless we're in quick-add mode and not expanded.
  const detail = !lockedToItem || showDetails;
  const { data: existing, isLoading } = useVehicle(vehicleId);
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const { data: dealerOptions = [] } = useDealerOptions();
  const { data: itemOptions = [] } = useItemOptions();
  const create = useCreateVehicle();
  const update = useUpdateVehicle();

  const form = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleFormSchema),
    defaultValues: presetItemId
      ? { ...emptyVehicle, itemId: presetItemId }
      : emptyVehicle,
  });
  const lockedItem = itemOptions.find((o) => o.id === presetItemId);

  // Inherit the model's own details from the catalog item (name, image, cost,
  // price) so they aren't re-entered per unit. Only unit-specific fields (VIN,
  // serials, battery health, colour, location) are captured on the form.
  useEffect(() => {
    if (lockedToItem && lockedItem) {
      if (!form.getValues("model")) form.setValue("model", lockedItem.itemName);
      if (!form.getValues("purchaseRate"))
        form.setValue("purchaseRate", lockedItem.valuationRate);
      if (!form.getValues("sellingRate"))
        form.setValue("sellingRate", lockedItem.salesRate);
      if (!form.getValues("imageUrl") && lockedItem.imageUrl)
        form.setValue("imageUrl", lockedItem.imageUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedToItem, lockedItem]);
  const specs = useFieldArray({
    control: form.control,
    name: "specifications",
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        vin: existing.vin,
        itemId: existing.itemId ?? "",
        model: existing.model,
        variant: existing.variant ?? "",
        color: existing.color ?? "",
        motorSerial: existing.motorSerial ?? "",
        batterySerial: existing.batterySerial ?? "",
        controllerSerial: existing.controllerSerial ?? "",
        batterySoH: existing.batterySoH,
        status: existing.status,
        mfgDate: existing.mfgDate ? existing.mfgDate.slice(0, 10) : "",
        purchaseRate: existing.purchaseRate,
        sellingRate: existing.sellingRate,
        warehouseId: existing.warehouseId ?? "",
        dealerId: existing.dealerId ?? "",
        imageUrl: existing.imageUrl ?? null,
        remarks: existing.remarks ?? "",
        specifications: existing.specifications ?? [],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  const pending = create.isPending || update.isPending;

  function onSubmit(values: VehicleFormValues) {
    const done = (r: { id: string }) => router.push(`/dms/vehicles/${r.id}`);
    if (isEdit && vehicleId) {
      update.mutate({ id: vehicleId, values }, { onSuccess: done });
    } else {
      create.mutate(values, { onSuccess: done });
    }
  }

  if (isEdit && isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Identity</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {!lockedToItem && (
              <FormField
                control={form.control}
                name="imageUrl"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2 lg:col-span-4">
                    <FormLabel>Photo</FormLabel>
                    <FormControl>
                      <ImageUpload value={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="vin"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>VIN</FormLabel>
                  <FormControl>
                    <Input placeholder="MD2A…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="itemId"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Model (from catalog)</FormLabel>
                  {lockedToItem ? (
                    <FormControl>
                      <Input
                        readOnly
                        value={
                          lockedItem
                            ? `${lockedItem.itemName} · ${lockedItem.itemCode}`
                            : "Loading model…"
                        }
                        className="bg-muted/50"
                      />
                    </FormControl>
                  ) : (
                    <FormControl>
                      <Combobox
                        options={itemOptions.map((o) => ({
                          value: o.id,
                          label: `${o.itemName} · ${o.itemCode}`,
                        }))}
                        value={field.value ?? ""}
                        onChange={(v) => {
                          field.onChange(v);
                          const opt = itemOptions.find((o) => o.id === v);
                          if (opt) form.setValue("model", opt.itemName);
                        }}
                        placeholder="Link to a catalog item…"
                        searchPlaceholder="Search models…"
                      />
                    </FormControl>
                  )}
                  <FormDescription>
                    {lockedToItem
                      ? "Adding a unit of this catalog model."
                      : "Links this vehicle to a stock item so it shows in Finished Goods and can be sold to dealers from stock. Optional."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!lockedToItem && (
              <FormField
                control={form.control}
                name="model"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model name</FormLabel>
                    <FormControl>
                      <Input placeholder="City EV" {...field} />
                    </FormControl>
                    <FormDescription>
                      Auto-filled from the catalog item; edit if needed.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {detail && (
              <FormField
                control={form.control}
                name="variant"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Variant</FormLabel>
                    <FormControl>
                      <Input placeholder="Long Range" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {detail && (
              <FormField
                control={form.control}
                name="color"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Color</FormLabel>
                    <FormControl>
                      <Input placeholder="Pearl White" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </CardContent>
        </Card>

        {lockedToItem && !showDetails && (
          <button
            type="button"
            onClick={() => setShowDetails(true)}
            className="flex w-full items-center justify-between rounded-lg border border-dashed px-4 py-3 text-left text-sm transition-colors hover:border-primary/40 hover:bg-muted/40"
          >
            <span>
              <span className="font-medium">Add details</span>
              <span className="ml-2 text-xs text-muted-foreground">
                optional — serials, battery health, colour, location, dealer,
                pricing. You can also fill these later from the vehicle.
              </span>
            </span>
            <Plus className="size-4 shrink-0 text-muted-foreground" />
          </button>
        )}

        {detail && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">EV powertrain</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="motorSerial"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motor Serial</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="controllerSerial"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Controller Serial</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="batterySerial"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Battery Serial</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="batterySoH"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Battery SoH (%)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      placeholder="100"
                      value={field.value ?? ""}
                      onChange={numChange(field.onChange, true)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>
        )}

        {detail && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Commercial</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="warehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Location (warehouse)</FormLabel>
                  <FormControl>
                    <Combobox
                      options={[
                        { value: "", label: "— Unassigned —" },
                        ...warehouseOptions.map((w) => ({
                          value: w.id,
                          label: w.warehouseName,
                        })),
                      ]}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      placeholder="— Unassigned —"
                      searchPlaceholder="Search warehouses…"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="dealerId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Dealer</FormLabel>
                  <FormControl>
                    <Combobox
                      options={[
                        { value: "", label: "— Unassigned —" },
                        ...dealerOptions.map((d) => ({
                          value: d.id,
                          label: d.name,
                        })),
                      ]}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      placeholder="— Unassigned —"
                      searchPlaceholder="Search dealers…"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="mfgDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mfg Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="purchaseRate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Purchase Rate</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={field.value}
                      onChange={numChange(field.onChange)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="sellingRate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Selling Rate</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={field.value}
                      onChange={numChange(field.onChange)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem className="lg:col-span-3">
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional…" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>
        )}

        {!lockedToItem ? (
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
                No specifications. Add extra details like Tyre size, Charger
                type, Insurance, RTO, Warranty pack…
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
                            <Input placeholder="Label (e.g. Tyre size)" {...field} />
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
                            <Input placeholder="Value (e.g. 215/55 R17)" {...field} />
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
        ) : detail ? (
          <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
            Model specs (tyre size, charger type, warranty pack…) come from the
            catalog item — no need to re-enter them per unit.
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending
              ? "Saving…"
              : isEdit
                ? "Save changes"
                : lockedToItem
                  ? "Add unit"
                  : "Add vehicle"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
