"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/axios";
import { Combobox } from "@/components/ui/combobox";
import type { VehicleModel } from "@/lib/services/crm-models";

// The vehicle models come from Seeka's product list (Stock → Products), so a
// model added there shows up here and staff can't type one that isn't sold.

let cache: Promise<VehicleModel[]> | null = null;
export function useVehicleModels() {
  const [models, setModels] = useState<VehicleModel[] | null>(null);
  useEffect(() => {
    cache ??= api.get<VehicleModel[]>("/crm/models").then(({ data }) => data).catch(() => { cache = null; return []; });
    let alive = true;
    cache.then((m) => alive && setModels(m));
    return () => { alive = false; };
  }, []);
  return models;
}

export function ModelPicker({
  value, onChange, placeholder = "Pick a model", allowNone = true, className,
}: { value: string; onChange: (v: string) => void; placeholder?: string; allowNone?: boolean; className?: string }) {
  const models = useVehicleModels();
  const options = [
    ...(allowNone ? [{ value: "", label: "Not decided yet" }] : []),
    ...(models ?? []).map((m) => ({ value: m.name, label: m.name })),
  ];
  return (
    <Combobox
      className={className}
      options={options}
      value={value}
      onChange={onChange}
      placeholder={models === null ? "Loading models…" : models.length === 0 ? "No models in Seeka's product list" : placeholder}
      searchPlaceholder="Search models…"
      emptyText="Not in Seeka's product list"
    />
  );
}
