import { PageHeader } from "@/components/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getFinishedGoods, finishedGoodsAnalytics } from "@/lib/services/finished-goods";
import { FinishedGoodsAnalytics } from "@/features/finished-goods/finished-goods-analytics";
import { FinishedGoodsProducts } from "@/modules/manufacturing/finished-goods-products";

export const metadata = { title: "Finished Goods · Seeka Motor" };
export const dynamic = "force-dynamic";

// Finished product navigation: products built via work orders and which team
// built them — the internal view of the showroom.
export default async function FinishedGoodsPage() {
  const [products, analytics] = await Promise.all([
    getFinishedGoods(),
    finishedGoodsAnalytics(),
  ]);

  return (
    <>
      <PageHeader
        title="Finished Goods"
        subtitle="Products built via Work Orders — quantity is what each team actually produced (seeded or transferred-in stock isn't counted)"
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <FinishedGoodsAnalytics data={analytics} />
        </TabsContent>

        <TabsContent value="products" className="mt-4">
          <FinishedGoodsProducts products={products} />
        </TabsContent>
      </Tabs>
    </>
  );
}
