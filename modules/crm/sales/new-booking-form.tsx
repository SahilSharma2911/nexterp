"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ListResponse } from "@/lib/api-list";
import { useFormDraft } from "@/components/form-draft";
import { fmtMoney } from "@/lib/format";
import type { PriceRow } from "./schema";

const schema = z.object({
  customerId: z.string().min(1, "Select a customer"),
  model: z.string().trim().min(1, "Model is required"),
  variant: z.string().trim().optional(),
  amount: z.number().min(0, "Amount must be ≥ 0"),
  expectedDeliveryAt: z.string().optional(),
  notes: z.string().trim().optional(),
});
type Values = z.infer<typeof schema>;
type Cust = { id: string; name: string; mobile: string };

// Standalone booking (no lead needed — the dealer is resolved from the user's
// CRM scope). A booking raised from a lead's quotation still uses the lead flow.
export function NewBookingForm() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Cust[]>([]);
  const [prices, setPrices] = useState<PriceRow[]>([]);
  useEffect(() => {
    api.get<PriceRow[]>("/crm/prices").then(({ data }) => setPrices(data.filter((p) => p.active))).catch(() => setPrices([]));
  }, []);
  useEffect(() => {
    api
      .get<ListResponse<Cust>>("/crm/customers?limit=100")
      .then(({ data }) => setCustomers(data.rows))
      .catch(() => setCustomers([]));
  }, []);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: "",
      model: "",
      variant: "",
      amount: 0,
      expectedDeliveryAt: "",
      notes: "",
    },
  });

  const draft = useFormDraft("crm-booking-new", form);

  const run = useMutation({
    mutationFn: async (v: Values) => {
      const { data } = await api.post<{ id: string; name: string }>(
        "/crm/bookings",
        {
          customerId: v.customerId,
          model: v.model,
          variant: v.variant || null,
          amount: v.amount,
          expectedDeliveryAt: v.expectedDeliveryAt || null,
          notes: v.notes || null,
        },
      );
      return data;
    },
    onSuccess: (b) => {
      draft.clear();
      toast.success(`Booking ${b.name} created`);
      router.push(`/crm/bookings/${b.id}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Same lookup the server uses: model + variant, else the model's base price.
  const eq = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  const [wModel, wVariant] = useWatch({ control: form.control, name: ["model", "variant"] });
  const platform =
    prices.find((p) => eq(p.model, wModel) && eq(p.variant, wVariant)) ??
    (wVariant?.trim() ? prices.find((p) => eq(p.model, wModel) && !p.variant) : undefined);

  const custOpts = customers.map((c) => ({
    value: c.id,
    label: `${c.name} · ${c.mobile}`,
  }));

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((v) => run.mutate(v))}
        className="space-y-4"
      >
        {draft.bar}
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="customerId"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Customer</FormLabel>
                  <FormControl>
                    <Combobox
                      options={custOpts}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select a customer…"
                      searchPlaceholder="Search name or mobile…"
                    />
                  </FormControl>
                  <FormDescription>
                    {customers.length === 0
                      ? "No customers yet — capture a lead first (customers are created from leads)."
                      : "Customers are created when a lead is captured."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="model"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Model</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Seeka City EV" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="variant"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Variant (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. 72V · 50A" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Booking price (₹)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="any"
                      min="0"
                      disabled={!!platform}
                      value={platform ? platform.exShowroom : field.value}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === "" ? 0 : Number(e.target.value),
                        )
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    {platform
                      ? `Platform price ${fmtMoney(platform.exShowroom)} — the booking uses it. A manager can change it on the booking, with a reason.`
                      : "No platform price for this model — enter the price."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="expectedDeliveryAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Expected delivery (optional)</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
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
                  <FormLabel>Notes (optional)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Anything to note…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/crm/bookings")}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={run.isPending}>
            {run.isPending ? "Creating…" : "Create booking"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
