"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { api } from "@/lib/axios";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MultiFileUpload } from "@/components/multi-file-upload";

// Portal (dealer/distributor) vehicle documents — upload for the holder, read
// for everyone else. Saves via the dealer-scoped portal route.
export function PortalVehicleDocuments({
  vehicleId,
  initial,
  canEdit,
  packingSlipHref,
}: {
  vehicleId: string;
  initial: string[];
  canEdit: boolean;
  packingSlipHref?: string | null;
}) {
  const [docs, setDocs] = useState<string[]>(initial);
  const [saving, setSaving] = useState(false);

  async function save(next: string[]) {
    setDocs(next);
    setSaving(true);
    try {
      await api.post(`/portal/vehicles/${vehicleId}/documents`, { documents: next });
    } catch {
      toast.error("Could not save documents");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <FileText className="size-4 text-muted-foreground" /> Documents
          {saving && <span className="text-xs font-normal text-muted-foreground">· saving…</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {packingSlipHref && (
          <div className="mb-4 rounded-lg border bg-muted/30 p-3">
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Generated
            </p>
            <Link
              href={packingSlipHref}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              <FileText className="size-4" /> Packing slip
            </Link>
          </div>
        )}
        {canEdit ? (
          <MultiFileUpload value={docs} onChange={save} />
        ) : docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents uploaded.</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {docs.map((u, i) => (
              <li key={i}>
                <a
                  href={u}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-primary hover:underline"
                >
                  <FileText className="size-3.5" /> Document {i + 1}
                </a>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
