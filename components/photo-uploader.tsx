"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";

export type UploaderPhoto = { id: string; url: string; caption?: string | null };

// Reusable photo grid + upload tile. Uploads via POST /api/uploads and hands the
// stored URL back through onAdd; the caller persists it and refreshes.
export function PhotoUploader({
  photos,
  canWrite,
  onAdd,
  onRemove,
  emptyLabel = "No photos",
  columns = 3,
}: {
  photos: UploaderPhoto[];
  canWrite: boolean;
  onAdd: (url: string) => Promise<unknown> | void;
  onRemove: (id: string) => void;
  emptyLabel?: string;
  columns?: 3 | 4;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Upload failed");
      await onAdd(data.url as string);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <div
        className={
          columns === 4
            ? "grid grid-cols-4 gap-2"
            : "grid grid-cols-3 gap-2"
        }
      >
        {photos.map((p) => (
          <div
            key={p.id}
            className="group relative aspect-square overflow-hidden rounded-lg border bg-muted/40"
          >
            <Image
              src={p.url}
              alt={p.caption ?? "photo"}
              fill
              sizes="160px"
              className="object-cover"
              unoptimized
            />
            {canWrite && (
              <button
                type="button"
                onClick={() => onRemove(p.id)}
                className="absolute top-1 right-1 hidden rounded-md bg-background/80 p-1 text-destructive group-hover:block"
                title="Remove photo"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        ))}

        {canWrite && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-muted/30 text-xs text-muted-foreground transition-colors hover:bg-muted"
          >
            {uploading ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <ImagePlus className="size-5" />
            )}
            <span>{uploading ? "Uploading…" : "Add photo"}</span>
          </button>
        )}
      </div>

      {photos.length === 0 && !canWrite && (
        <p className="pt-2 text-sm text-muted-foreground">{emptyLabel}</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
        }}
      />
    </div>
  );
}
