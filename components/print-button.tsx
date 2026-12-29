"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

// Triggers the browser print dialog — used in a server page's header so the
// print action sits at the top instead of inside the printed content.
export function PrintButton({ label = "Print / Save PDF" }: { label?: string }) {
  return (
    <Button size="sm" variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" /> {label}
    </Button>
  );
}
