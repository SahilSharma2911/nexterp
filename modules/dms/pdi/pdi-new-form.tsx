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
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useVehicleOptions } from "@/modules/dms/vehicles/queries";
import { createPdiSchema, type CreatePdiValues } from "./schema";
import { useCreatePdi } from "./queries";

export function PdiNewForm({ prefillVehicleId }: { prefillVehicleId?: string }) {
  const router = useRouter();
  const { data: vehicleOptions = [] } = useVehicleOptions();
  const create = useCreatePdi();

  const form = useForm<CreatePdiValues>({
    resolver: zodResolver(createPdiSchema),
    defaultValues: {
      vehicleId: prefillVehicleId ?? "",
      inspector: "",
      location: "",
      scheduledAt: "",
    },
  });

  async function onSubmit(values: CreatePdiValues) {
    const row = await create.mutateAsync(values);
    router.push(`/dms/pdi/${row.id}`);
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="grid max-w-2xl gap-5"
          >
            <FormField
              control={form.control}
              name="vehicleId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Vehicle</FormLabel>
                  <FormControl>
                    <Combobox
                      options={vehicleOptions.map((v) => ({
                        value: v.id,
                        label: `${v.vin} · ${v.model}`,
                      }))}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select a vehicle…"
                      searchPlaceholder="Search VIN or model…"
                      emptyText="No vehicles"
                    />
                  </FormControl>
                  <FormDescription>
                    The standard checklist and sign-off roles are seeded
                    automatically.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="inspector"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lead inspector</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        placeholder="Name"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="location"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bay / location</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        placeholder="e.g. PDI Bay 2"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="scheduledAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Scheduled for</FormLabel>
                  <FormControl>
                    <Input
                      type="datetime-local"
                      {...field}
                      value={field.value ?? ""}
                      className="w-full sm:w-64"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex items-center gap-2">
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Opening…" : "Open PDI"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
