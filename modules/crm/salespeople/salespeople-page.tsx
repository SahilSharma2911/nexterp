"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { SalespeopleView } from "./salespeople-view";
import { ManagersView } from "./managers-view";
import { ManagerDetailView } from "./manager-detail";

// Central: Seeka's own sales managers first, then every dealer's sales team.
// A Seeka sales manager: their own dealers & tasks, then those dealers' teams.
// A dealer owner / manager: just their own team.
export function SalespeoplePage() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { data: me } = useCrmMe();
  if (!me) return <Skeleton className="h-96 w-full" />;
  if (me.level !== "central" && me.level !== "region") return <SalespeopleView />;

  const tab = sp.get("team") === "dealer" ? "dealer" : "seeka";
  const go = (v: string) => router.replace(`${pathname}${v === "dealer" ? "?team=dealer" : ""}`, { scroll: false });
  return (
    <Tabs value={tab} onValueChange={go}>
      <TabsList>
        <TabsTrigger value="seeka">{me.level === "central" ? "Seeka sales managers" : "My dealers & tasks"}</TabsTrigger>
        <TabsTrigger value="dealer">Dealer sales executives</TabsTrigger>
      </TabsList>
      <TabsContent value="seeka">{me.level === "central" ? <ManagersView /> : <ManagerDetailView id={me.userId} />}</TabsContent>
      <TabsContent value="dealer"><SalespeopleView /></TabsContent>
    </Tabs>
  );
}
