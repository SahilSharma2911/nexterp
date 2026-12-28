"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// Manages an array of uploaded file URLs (documents, PDFs, any type) — add
// several at once, remove individually, each a download link. Reuses
// POST /api/uploads (S3 in prod, local disk in dev).
export function MultiFileUpload({
  value,
  onChange,
  max = 10,
  accept,
  label = "Upload files",
  className,
}: {
  value: string[] | null | undefined;
  onChange: (urls: string[]) => void;
  max?: number;
  accept?: string;
  label?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const urls = value ?? [];

  async function handleFiles(files: FileList) {
    const picked = Array.from(files).slice(0, max - urls.length);
    if (!picked.length) return;
    setUploading(true);
    const added: string[] = [];
    try {
      for (const file of picked) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/uploads", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Upload failed");
        added.push(data.url as string);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      if (added.length) onChange([...urls, ...added]);
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const nameOf = (u: string) =>
    decodeURIComponent(u.split("/").pop() ?? "File");

  return (
    <div className={cn("space-y-2", className)}>
      {urls.length > 0 && (
        <ul className="space-y-1.5">
          {urls.map((u, i) => (
            <li
              key={`${u}-${i}`}
              className="flex items-center gap-2 rounded-md border bg-card px-2.5 py-1.5 text-sm"
            >
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <a
                href={u}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate text-primary hover:underline"
              >
                {nameOf(u)}
              </a>
              <button
                type="button"
                onClick={() => onChange(urls.filter((_, j) => j !== i))}
                className="shrink-0 text-muted-foreground hover:text-foreground"
                aria-label="Remove"
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {urls.length < max && (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Upload className="size-4" />
          )}
          {uploading ? "Uploading…" : label}
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        className="hidden"
        onChange={(e) => e.target.files && handleFiles(e.target.files)}
      />
    </div>
  );
}
