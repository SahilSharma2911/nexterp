"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Dealer filter for the allocation history — drives a ?dealer= query param.
export function AllocationFilter({
  dealers,
  value,
}: {
  dealers: { id: string; name: string }[];
  value: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  function onChange(v: string) {
    const params = new URLSearchParams(sp.toString());
    if (v === "__all__") params.delete("dealer");
    else params.set("dealer", v);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <Select value={value || "__all__"} onValueChange={onChange}>
      <SelectTrigger className="w-56">
        <SelectValue placeholder="All dealers" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all__">All dealers</SelectItem>
        {dealers.map((d) => (
          <SelectItem key={d.id} value={d.id}>
            {d.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
