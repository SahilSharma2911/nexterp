"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCanWrite } from "@/components/session-context";
import type { PdiPhotoRow } from "./schema";
import { useAddPdiPhoto, useRemovePdiPhoto } from "./queries";

export function PdiPhotos({
  pdiId,
  photos,
  readOnly,
}: {
  pdiId: string;
  photos: PdiPhotoRow[];
  readOnly?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const add = useAddPdiPhoto(pdiId);
  const remove = useRemovePdiPhoto(pdiId);

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Upload failed");
      await add.mutateAsync({ url: data.url as string });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">Photo Documentation</CardTitle>
        <span className="text-xs text-muted-foreground">
          {photos.length} photo{photos.length === 1 ? "" : "s"}
        </span>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <div
              key={p.id}
              className="group relative aspect-square overflow-hidden rounded-lg border bg-muted/40"
            >
              <Image
                src={p.url}
                alt={p.caption ?? "PDI photo"}
                fill
                sizes="160px"
                className="object-cover"
                unoptimized
              />
              {canWrite && (
                <button
                  type="button"
                  onClick={() => remove.mutate(p.id)}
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
          <p className="pt-3 text-sm text-muted-foreground">
            No photos attached.
          </p>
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
      </CardContent>
    </Card>
  );
}
