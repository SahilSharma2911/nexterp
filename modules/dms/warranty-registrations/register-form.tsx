"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useVehicleOptions } from "@/modules/dms/vehicles/queries";
import { useWarrantyPlanOptions } from "@/modules/dms/warranty-plans/queries";
import { registerSchema, type RegisterValues } from "./schema";

export function WarrantyRegisterForm({ prefillVehicleId }: { prefillVehicleId?: string } = {}) {
  const router = useRouter();
  // Only warranty-eligible vehicles — a warranty is for a sold finished vehicle
  // (a VIN unit), never a stock item or spare part.
  const { data: vehicles = [] } = useVehicleOptions("warranty");
  const { data: plans = [] } = useWarrantyPlanOptions();
  const [pending, setPending] = useState(false);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      vehicleId: prefillVehicleId ?? "",
      planId: "",
      deliveryDate: "",
      invoiceNo: "",
      invoiceDate: "",
      notes: "",
    },
  });

  async function onSubmit(values: RegisterValues) {
    setPending(true);
    try {
      const { data } = await api.post<{ id: string; certNo: string }>(
        "/warranty-registrations",
        values,
      );
      toast.success(`Registered · ${data.certNo}`);
      router.push(`/dms/warranties/registrations/${data.id}`);
    } catch (e) {
      const msg =
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Could not register";
      toast.error(msg);
      setPending(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Register warranty</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="vehicleId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Vehicle</FormLabel>
                  <FormControl>
                    <Combobox
                      options={vehicles.map((v) => ({
                        value: v.id,
                        label:
                          `${v.vin} · ${v.model}` +
                          (v.customerName ? ` · ${v.customerName}` : "") +
                          (v.status ? ` · ${v.status.replace(/_/g, " ").toLowerCase()}` : ""),
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Pick a vehicle…"
                      searchPlaceholder="Search VIN / model…"
                    />
                  </FormControl>
                  <FormDescription>
                    {vehicles.length === 0
                      ? "No eligible vehicles — a warranty is only for a delivered/at-dealer vehicle that isn't already registered."
                      : "Sold finished vehicles only (a VIN unit) — not stock items or spare parts."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="planId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Warranty plan</FormLabel>
                  <FormControl>
                    <Combobox
                      options={plans.map((p) => ({
                        value: p.id,
                        label: `${p.name} · ${p.code}`,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Pick a plan…"
                      searchPlaceholder="Search plans…"
                    />
                  </FormControl>
                  <FormDescription>
                    Coverages are generated from the plan&apos;s component lines.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="deliveryDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Delivery date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormDescription>Warranty starts from this date.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="invoiceNo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Invoice no.</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional…" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="invoiceDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Invoice date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional…" {...field} value={field.value ?? ""} />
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
          <Button type="submit" disabled={pending}>
            {pending ? "Registering…" : "Register & issue certificate"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
