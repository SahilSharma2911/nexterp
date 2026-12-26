"use client";

import { parseAsString, useQueryState } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DealerNetworkView } from "./dealer-network";

// The dealership network as two clear lenses, both card-based: distributors
// (each with the dealers under it) and the independent dealers on their own.
export function DealersView() {
  const [tab, setTab] = useQueryState(
    "view",
    parseAsString.withDefault("distributors"),
  );

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="distributors">Distributors</TabsTrigger>
        <TabsTrigger value="independents">Independent dealers</TabsTrigger>
      </TabsList>
      <TabsContent value="distributors" className="mt-4">
        <DealerNetworkView view="distributors" />
      </TabsContent>
      <TabsContent value="independents" className="mt-4">
        <DealerNetworkView view="independents" />
      </TabsContent>
    </Tabs>
  );
}
