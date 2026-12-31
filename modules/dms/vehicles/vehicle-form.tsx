"use client";

import { useEffect } from "react";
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
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useItemOptions } from "@/features/items/queries";
import { pickItemPrice } from "@/features/items/schema";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import {
  emptyVehicle,
  vehicleFormSchema,
  REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LABELS,
  VEHICLE_STATUSES,
  VEHICLE_STATUS_LABELS,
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
  // When launched from a catalog model ("Add unit"), the item is fixed.
  const lockedToItem = !isEdit && !!presetItemId;
  const { data: existing, isLoading } = useVehicle(vehicleId);
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const { data: dealerOptions = [] } = useDealerOptions();
  // A vehicle is a unit of a finished good — a product actually produced by
  // manufacturing (has a BoM). Not spare parts, raw materials, or catalog-only
  // products with no BoM.
  const { data: itemOptions = [] } = useItemOptions("finishedGood");
  const create = useCreateVehicle();
  const update = useUpdateVehicle();

  const form = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleFormSchema),
    defaultValues: presetItemId
      ? { ...emptyVehicle, itemId: presetItemId }
      : emptyVehicle,
  });
  const lockedItem = itemOptions.find((o) => o.id === presetItemId);
  // Pull name / image / cost / price from a chosen catalog item.
  function inheritFromItem(opt: (typeof itemOptions)[number] | undefined) {
    if (!opt) return;
    form.setValue("model", opt.itemName);
    form.setValue("purchaseRate", opt.valuationRate);
    // A vehicle is sold to an end customer → default to the Customer Price
    // (falling back to the dealer / legacy price, then cost, when unset).
    form.setValue("sellingRate", pickItemPrice(opt, "customer"));
    if (opt.imageUrl) form.setValue("imageUrl", opt.imageUrl);
    if (opt.defaultWarehouseId)
      form.setValue("warehouseId", opt.defaultWarehouseId);
  }

  // Inherit the model's own details from the catalog item (name, image, cost,
  // price) so they aren't re-entered per unit. Only unit-specific fields (VIN,
  // serials, battery health, colour, location) are captured on the form.
  useEffect(() => {
    if (lockedToItem && lockedItem && !form.getValues("model")) {
      inheritFromItem(lockedItem);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedToItem, lockedItem]);
  const specs = useFieldArray({
    control: form.control,
    name: "specifications",
  });

  // Whether the picked model needs RTO registration. Reads the chosen catalog
  // item; on edit without a (re)selection, falls back to the saved vehicle's
  // inherited flag. Default true so unknown models still prompt for registration.
  const pickedItemId = form.watch("itemId");
  const rtoRequired =
    itemOptions.find((o) => o.id === pickedItemId)?.rtoRequired ??
    existing?.rtoRequired ??
    true;

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        vin: existing.vin,
        chassisNo: existing.chassisNo ?? "",
        keyNo: existing.keyNo ?? "",
        itemId: existing.itemId ?? "",
        model: existing.model,
        variant: existing.variant ?? "",
        color: existing.color ?? "",
        motorSerial: existing.motorSerial ?? "",
        controllerSerial: existing.controllerSerial ?? "",
        inverterSerial: existing.inverterSerial ?? "",
        batterySerial: existing.batterySerial ?? "",
        bmsSerial: existing.bmsSerial ?? "",
        chargerSerial: existing.chargerSerial ?? "",
        batterySoH: existing.batterySoH,
        status: existing.status,
        mfgDate: existing.mfgDate ? existing.mfgDate.slice(0, 10) : "",
        purchaseRate: existing.purchaseRate,
        sellingRate: existing.sellingRate,
        warehouseId: existing.warehouseId ?? "",
        dealerId: existing.dealerId ?? "",
        imageUrl: existing.imageUrl ?? null,
        registrationNo: existing.registrationNo ?? "",
        registrationStatus: existing.registrationStatus,
        rtoOffice: existing.rtoOffice ?? "",
        registeredAt: existing.registeredAt ? existing.registeredAt.slice(0, 10) : "",
        insurer: existing.insurer ?? "",
        insurancePolicyNo: existing.insurancePolicyNo ?? "",
        insuranceValidTill: existing.insuranceValidTill ? existing.insuranceValidTill.slice(0, 10) : "",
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
      // A new vehicle is always a unit of a catalog model — the model carries
      // the generic details (variant, colour, specs, image, price).
      if (!values.itemId) {
        form.setError("itemId", { message: "Pick the model first" });
        return;
      }
      // Any stage past In-Stock means the unit has left Seeka — it must name a dealer.
      if (values.status !== "IN_STOCK" && !values.dealerId) {
        form.setError("dealerId", {
          message: "Pick the dealer this unit is with (required past In-Stock)",
        });
        return;
      }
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
              name="chassisNo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Chassis no.</FormLabel>
                  <FormControl>
                    <Input placeholder="If separate from VIN" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="keyNo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Key no.</FormLabel>
                  <FormControl>
                    <Input placeholder="Key / fob number" {...field} value={field.value ?? ""} />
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
                  <FormLabel>Finished good (model)</FormLabel>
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
                          inheritFromItem(itemOptions.find((o) => o.id === v));
                        }}
                        placeholder="Pick a model…"
                        searchPlaceholder="Search models…"
                      />
                    </FormControl>
                  )}
                  <FormDescription>
                    {lockedToItem
                      ? "Adding a unit of this finished good."
                      : "Pick the finished good (a product made from a BoM) this unit is. Its variant, colour, specs, image and price come from there."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {isEdit && (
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
            {isEdit && (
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
            {isEdit && (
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
              name="inverterSerial"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Inverter Serial</FormLabel>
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
              name="bmsSerial"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>BMS Serial</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="chargerSerial"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Charger Serial</FormLabel>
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

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">RTO registration &amp; insurance</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {rtoRequired ? (
              <>
                <FormField
                  control={form.control}
                  name="registrationStatus"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Registration status</FormLabel>
                      <FormControl>
                        <Combobox
                          options={REGISTRATION_STATUSES.map((s) => ({
                            value: s,
                            label: REGISTRATION_STATUS_LABELS[s],
                          }))}
                          value={field.value}
                          onChange={field.onChange}
                          placeholder="Status"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="registrationNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Registration no.</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. GJ01EV1234" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="rtoOffice"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>RTO office</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Ahmedabad RTO" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="registeredAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Registered on</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            ) : (
              <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground sm:col-span-2 lg:col-span-4">
                <span className="font-medium text-foreground">Non-RTO model</span> — no
                number plate / road-tax registration needed. Insurance can still be recorded below.
              </div>
            )}
            <FormField
              control={form.control}
              name="insurer"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Insurer</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. ICICI Lombard" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="insurancePolicyNo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Policy no.</FormLabel>
                  <FormControl>
                    <Input placeholder="Policy number" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="insuranceValidTill"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Insurance valid till</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Commercial</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {isEdit && (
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
            )}
            {/* Current stage — only when registering an existing unit, so an
                already-placed vehicle can be entered at its real stage (at a
                dealer / delivered) without re-walking allocate → dispatch. */}
            {!isEdit && (
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Current stage</FormLabel>
                    <FormControl>
                      <Combobox
                        options={VEHICLE_STATUSES.map((s) => ({
                          value: s,
                          label: VEHICLE_STATUS_LABELS[s],
                        }))}
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Select stage"
                      />
                    </FormControl>
                    <FormDescription>
                      Where this unit already is. Pick a dealer below for any stage past
                      In-Stock.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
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
                  <FormDescription>
                    {isEdit
                      ? "Usually set when allocating the unit to a dealer."
                      : "Required once the unit has left Seeka (allocated, in transit, at the dealer, or delivered)."}
                  </FormDescription>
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
            {isEdit && (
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
            )}
            {isEdit && (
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
            )}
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

        {isEdit ? (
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
        ) : (
          <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
            Model details (variant, colour, specs, image, price) come from the
            catalog item — set them once there. Here you only capture what&apos;s
            unique to this unit: VIN, serials, battery health, location.
          </p>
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
                : lockedToItem
                  ? "Add unit"
                  : "Add vehicle"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
