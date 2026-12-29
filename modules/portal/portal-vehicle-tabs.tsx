"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Thin client shell for the portal vehicle detail. The server page renders each
// section and passes it in as a slot, so all the content stays server-rendered
// (action buttons inside are client components, which is fine as RSC children).
export function PortalVehicleTabs({
  defaultTab = "overview",
  action,
  overview,
  pdi,
  handover,
}: {
  defaultTab?: string;
  // The vehicle's current action (Receive / Run PDI / Deliver …), shown on the
  // tab row so it never pushes the tab content down.
  action?: React.ReactNode;
  overview: React.ReactNode;
  pdi: React.ReactNode;
  handover: React.ReactNode;
}) {
  return (
    <Tabs defaultValue={defaultTab}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="pdi">PDI</TabsTrigger>
          <TabsTrigger value="handover">Handover</TabsTrigger>
        </TabsList>
        {action}
      </div>
      <TabsContent value="overview" className="mt-4 space-y-5">
        {overview}
      </TabsContent>
      <TabsContent value="pdi" className="mt-4">
        {pdi}
      </TabsContent>
      <TabsContent value="handover" className="mt-4">
        {handover}
      </TabsContent>
    </Tabs>
  );
}
