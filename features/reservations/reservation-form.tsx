"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useItemOptions } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import {
  emptyReservation,
  reservationFormSchema,
  RESERVATION_PURPOSE_LABELS,
  RESERVATION_REFERENCE_TYPES,
  type ReservationFormValues,
} from "./schema";
import { useCreateReservation, useReservationAvailability } from "./queries";

export function ReservationForm() {
  const router = useRouter();
  const { data: items = [] } = useItemOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const create = useCreateReservation();

  const form = useForm<ReservationFormValues>({
    resolver: zodResolver(reservationFormSchema),
    defaultValues: emptyReservation,
  });

  const selItem = form.watch("itemId");
  const selWh = form.watch("warehouseId");
  const { data: avail } = useReservationAvailability(selItem, selWh);

  function onSubmit(values: ReservationFormValues) {
    create.mutate(values, {
      onSuccess: () => router.push("/stock/reservations"),
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Reserve stock</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="itemId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Item</FormLabel>
                  <FormControl>
                    <Combobox
                      options={items.map((i) => ({
                        value: i.id,
                        label: `${i.itemCode} — ${i.itemName}`,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select an item…"
                      searchPlaceholder="Search items…"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="warehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Warehouse</FormLabel>
                  <FormControl>
                    <Combobox
                      options={warehouses.map((w) => ({
                        value: w.id,
                        label: w.warehouseName,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select a warehouse…"
                      searchPlaceholder="Search warehouses…"
                    />
                  </FormControl>
                  <FormDescription>
                    Reserves from available stock here.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="qty"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quantity</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0"
                      // Show an empty box (not a stuck "0") so it can be cleared
                      // and retyped; empty maps back to 0 for validation.
                      value={field.value === 0 ? "" : field.value}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === "" ? 0 : Number(e.target.value),
                        )
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    {avail
                      ? `Available ${avail.available} (on-hand ${avail.onHand}, reserved ${avail.reserved}).`
                      : "Can't exceed available (on-hand − reserved)."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="referenceType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reserved for</FormLabel>
                  <Select
                    value={field.value || "Manual"}
                    onValueChange={field.onChange}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {RESERVATION_REFERENCE_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {RESERVATION_PURPOSE_LABELS[t]}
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
              name="referenceNo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reference No.</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. WO-00012" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Optional…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Reserving…" : "Reserve stock"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
