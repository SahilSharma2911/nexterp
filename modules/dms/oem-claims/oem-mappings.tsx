"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSupplierOptions } from "@/features/suppliers/queries";
import {
  COMPONENT_LABELS,
  WARRANTY_COMPONENTS,
  type OemMappingRow,
} from "./schema";

export function OemMappings() {
  const { data: suppliers = [] } = useSupplierOptions();
  const [rows, setRows] = useState<OemMappingRow[]>([]);
  const [component, setComponent] = useState<(typeof WARRANTY_COMPONENTS)[number]>("BATTERY");
  const [supplierId, setSupplierId] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    api.get<OemMappingRow[]>("/oem-mappings").then(({ data }) => setRows(data));
  }, []);

  async function save() {
    if (!supplierId) {
      toast.error("Pick a supplier");
      return;
    }
    try {
      const { data } = await api.put<OemMappingRow[]>("/oem-mappings", {
        component,
        supplierId,
        notes: notes || null,
      });
      setRows(data);
      setNotes("");
      toast.success("Mapping saved");
    } catch {
      toast.error("Save failed");
    }
  }

  async function remove(c: string) {
    const { data } = await api.delete<OemMappingRow[]>(`/oem-mappings?component=${c}`);
    setRows(data);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Map a component to its OEM</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <Select value={component} onValueChange={(v) => setComponent(v as typeof component)}>
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WARRANTY_COMPONENTS.map((c) => (
                <SelectItem key={c} value={c}>
                  {COMPONENT_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Combobox
            options={suppliers.map((s) => ({ value: s.id, label: s.supplierName }))}
            value={supplierId}
            onChange={setSupplierId}
            placeholder="OEM / supplier…"
            searchPlaceholder="Search suppliers…"
          />
          <Input
            className="min-w-40 flex-1"
            placeholder="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button onClick={save}>Save mapping</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No mappings yet. Map each component to the OEM responsible for its warranty.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Component</th>
                  <th className="p-3 font-medium">OEM / supplier</th>
                  <th className="p-3 font-medium">Notes</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">
                      {COMPONENT_LABELS[m.component as keyof typeof COMPONENT_LABELS] ?? m.component}
                    </td>
                    <td className="p-3">{m.supplier}</td>
                    <td className="p-3 text-muted-foreground">{m.notes ?? "—"}</td>
                    <td className="p-3 text-right">
                      <Button size="icon" variant="ghost" className="size-8" onClick={() => remove(m.component)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
