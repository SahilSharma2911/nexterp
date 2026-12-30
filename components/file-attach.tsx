"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// Single document attachment (invoice, challan…) via POST /api/uploads/file.
export function FileAttach({
  value,
  onChange,
  label = "Attach invoice / challan",
}: {
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  /** Button text, e.g. "Attach file". */
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/file", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Upload failed");
      onChange(data.url as string);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  const fileName = value ? decodeURIComponent(value.split("/").pop() ?? "Document") : "";

  return (
    <div className="flex items-center gap-2">
      {value ? (
        <>
          <a
            href={value}
            target="_blank"
            rel="noreferrer"
            className="flex min-w-0 items-center gap-1.5 text-sm text-primary hover:underline"
          >
            <FileText className="size-4 shrink-0" />
            <span className="truncate">{fileName}</span>
          </a>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => onChange(null)}
            aria-label="Remove attachment"
          >
            <X className="size-4" />
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => ref.current?.click()}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
          {label}
        </Button>
      )}
      <input
        ref={ref}
        type="file"
        accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
        }}
      />
    </div>
  );
}
