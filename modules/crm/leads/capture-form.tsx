"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import { useFormDraft } from "@/components/form-draft";
import { Combobox } from "@/components/ui/combobox";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { ModelPicker } from "@/modules/crm/model-picker";
import {
  LEAD_SOURCES,
  manualLeadSchema,
  type ManualLeadValues,
} from "./schema";

export function LeadCaptureForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  // A Seeka sales manager adds leads for one of their own dealers (the list is already theirs only).
  const { data: me } = useCrmMe();
  const manager = me?.level === "region";
  const { data: dealers = [] } = useDealerOptions();
  const form = useForm<ManualLeadValues>({
    resolver: zodResolver(manualLeadSchema),
    defaultValues: {
      name: "", mobile: "", altMobile: "", email: "", city: "", state: "", pinCode: "",
      referralName: "", campaign: "", consent: false,
      source: "Website", interestedModel: "", purchaseTimeline: "", priority: "NORMAL", message: "",
    },
  });
  const draft = useFormDraft("crm-lead-new", form);

  async function onSubmit(v: ManualLeadValues) {
    if (manager && !v.dealerId) { form.setError("dealerId", { message: "Pick one of your dealers" }); return; }
    setPending(true);
    try {
      const { data } = await api.post<{
        id: string; name: string; dealer: string | null;
        existingCustomer: { code: string; name: string } | null;
      }>("/crm/leads", v);
      if (data.existingCustomer)
        toast.info(`Existing customer ${data.existingCustomer.name} (${data.existingCustomer.code}) — the inquiry was added to their history.`);
      toast.success(data.dealer ? `${data.name} → ${data.dealer}` : `${data.name} → unassigned queue`);
      draft.clear();
      router.push(`/crm/leads/${data.id}`);
    } catch (e) {
      toast.error(errMsg(e, "Capture failed"));
      setPending(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {draft.bar}
        {manager && (
          <Card>
            <CardHeader><CardTitle className="text-sm">Dealer</CardTitle></CardHeader>
            <CardContent>
              <FormField control={form.control} name="dealerId" render={({ field }) => (
                <FormItem className="max-w-sm">
                  <FormLabel>For which of your dealers? *</FormLabel>
                  <FormControl>
                    <Combobox
                      options={dealers.map((d) => ({ value: d.id, label: d.name }))}
                      value={field.value ?? ""} onChange={field.onChange}
                      placeholder="Pick a dealer" searchPlaceholder="Search your dealers…"
                    />
                  </FormControl>
                  <FormDescription>The dealer gets the lead to accept, like any assigned lead.</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle className="text-sm">Customer</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem><FormLabel>Name *</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="mobile" render={({ field }) => (
              <FormItem><FormLabel>Mobile *</FormLabel><FormControl><Input {...field} /></FormControl>
                <FormDescription>Used to detect an existing customer.</FormDescription><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="altMobile" render={({ field }) => (
              <FormItem><FormLabel>Alternate mobile</FormLabel><FormControl><Input {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="email" render={({ field }) => (
              <FormItem><FormLabel>Email *</FormLabel><FormControl><Input {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="city" render={({ field }) => (
              <FormItem><FormLabel>City</FormLabel><FormControl><Input {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="state" render={({ field }) => (
              <FormItem><FormLabel>State</FormLabel><FormControl><Input {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="consent" render={({ field }) => (
              <FormItem className="flex flex-row items-center gap-2 space-y-0 self-end rounded-lg border bg-muted/30 p-3">
                <FormControl><input type="checkbox" checked={!!field.value} onChange={(e) => field.onChange(e.target.checked)} /></FormControl>
                <FormLabel className="!mt-0 font-normal">Customer agrees to updates on email and WhatsApp</FormLabel>
              </FormItem>
            )} />
            <FormField control={form.control} name="pinCode" render={({ field }) => (
              <FormItem><FormLabel>PIN code *</FormLabel><FormControl><Input {...field} value={field.value ?? ""} /></FormControl>
                <FormDescription>{manager ? "Saved with the customer's details." : "Drives automatic dealer routing."}</FormDescription><FormMessage /></FormItem>
            )} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Inquiry</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField control={form.control} name="source" render={({ field }) => (
              <FormItem><FormLabel>Source</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl><SelectTrigger className="w-full"><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent>{LEAD_SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select><FormMessage /></FormItem>
            )} />
            {/referral/i.test(form.watch("source")) && (
              <FormField control={form.control} name="referralName" render={({ field }) => (
                <FormItem><FormLabel>Referred by</FormLabel><FormControl><Input placeholder="Name / customer code" {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
              )} />
            )}
            <FormField control={form.control} name="campaign" render={({ field }) => (
              <FormItem><FormLabel>Campaign</FormLabel><FormControl><Input placeholder="Optional — ad / event name" {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="interestedModel" render={({ field }) => (
              <FormItem><FormLabel>Interested model</FormLabel><FormControl><ModelPicker value={field.value ?? ""} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="purchaseTimeline" render={({ field }) => (
              <FormItem><FormLabel>Purchase timeline</FormLabel><FormControl><Input placeholder="e.g. 30 days" {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="priority" render={({ field }) => (
              <FormItem><FormLabel>Priority</FormLabel>
                <Select value={field.value ?? "NORMAL"} onValueChange={field.onChange}>
                  <FormControl><SelectTrigger className="w-full"><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent><SelectItem value="NORMAL">Normal</SelectItem><SelectItem value="HIGH">High</SelectItem></SelectContent>
                </Select><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="message" render={({ field }) => (
              <FormItem className="sm:col-span-2 lg:col-span-3"><FormLabel>Message</FormLabel><FormControl><Input placeholder="Customer message…" {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>
            )} />
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Capture lead"}</Button>
        </div>
      </form>
    </Form>
  );
}
