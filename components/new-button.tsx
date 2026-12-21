"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";
import type { Area } from "@/lib/permissions";

// Primary "create" action for a list page — lives in the PageHeader (top),
// gated by write permission for the area. Renders nothing for read-only users.
export function NewButton({
  href,
  label,
  area,
  altArea,
}: {
  href: string;
  label: string;
  area: Area;
  // Optional second area that also unlocks the button (e.g. a Purchase Receipt
  // is writable by Buying OR Stock — the warehouse receives goods).
  altArea?: Area;
}) {
  const canWriteArea = useCanWrite(area);
  const canWriteAlt = useCanWrite(altArea ?? area);
  if (!canWriteArea && !canWriteAlt) return null;
  return (
    <Button asChild size="sm">
      <Link href={href}>
        <Plus className="size-4" />
        {label}
      </Link>
    </Button>
  );
}
