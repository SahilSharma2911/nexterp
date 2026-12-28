"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Zap } from "lucide-react";
import { api } from "@/lib/axios";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { useCanWrite } from "@/components/session-context";

// Global switch: when ON (default), delivering a vehicle auto-registers its
// warranty (from the attached plan, else default coverage). When OFF, staff
// register every warranty by hand.
export function WarrantyAutoRegisterToggle() {
  const canWrite = useCanWrite("dms");
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<{ on: boolean }>("/warranties/auto-register")
      .then((r) => setOn(r.data.on))
      .catch(() => setOn(true));
  }, []);

  async function toggle(next: boolean) {
    if (!canWrite) return;
    setBusy(true);
    const prev = on;
    setOn(next);
    try {
      await api.post("/warranties/auto-register", { on: next });
      toast.success(next ? "Auto-registration ON" : "Auto-registration OFF — register manually");
    } catch {
      setOn(prev ?? true);
      toast.error("Couldn't change the setting");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10">
          <Zap className="size-5" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-medium">Auto-register warranty at delivery</p>
          <p className="text-xs text-muted-foreground">
            {on == null
              ? "Loading…"
              : on
                ? "On — delivering a vehicle issues its warranty automatically (attached plan, else default coverage)."
                : "Off — staff register each warranty by hand after delivery."}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={!!on}
            disabled={!canWrite || busy || on == null}
            onCheckedChange={(v) => toggle(!!v)}
          />
          <span className="text-muted-foreground">{on ? "Automatic" : "Manual"}</span>
        </label>
      </CardContent>
    </Card>
  );
}
