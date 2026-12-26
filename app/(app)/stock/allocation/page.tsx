import { redirect } from "next/navigation";

// The dealer allocation history now lives as the "Allocations" tab of the
// consolidated Distribution page. Keep this route working (old links, the
// sidebar alt-href) by sending it there. Creating an allocation and the detail
// view still live under /stock/allocation/new and /stock/allocation/[id].
export default function AllocationListRedirect() {
  redirect("/stock/item-requests?tab=allocations");
}
