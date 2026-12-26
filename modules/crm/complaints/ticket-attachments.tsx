"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Attachment } from "./schema";

// Photos / documents on a support ticket. Staff upload via /api/uploads/file;
// the public support form passes its own same-site endpoint.
export function TicketAttachments({
  value,
  onChange,
  max = 10,
  endpoint = "/api/uploads/file",
}: {
  value: Attachment[];
  onChange: (next: Attachment[]) => void;
  max?: number;
  endpoint?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(files: FileList) {
    setBusy(true);
    const added: Attachment[] = [];
    try {
      for (const file of Array.from(files).slice(0, max - value.length)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(endpoint, { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || `Couldn't upload ${file.name}`);
        added.push({ url: data.url as string, name: (data.fileName as string) || file.name });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      if (added.length) onChange([...value, ...added]);
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((a, i) => (
            <li key={a.url + i} className="flex max-w-64 items-center gap-1.5 rounded-lg border bg-card py-1 pr-1 pl-2.5 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <a href={a.url} target="_blank" rel="noreferrer" className="truncate text-primary hover:underline">{a.name}</a>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove ${a.name}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <X className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {value.length < max && (
        <>
          <input ref={ref} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => e.target.files?.length && upload(e.target.files)} />
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => ref.current?.click()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
            {busy ? "Uploading…" : "Attach photos / documents"}
          </Button>
        </>
      )}
    </div>
  );
}
