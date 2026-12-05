"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ItemArt } from "@/components/item-art";
import { useSetItemImage } from "./queries";

// The item's photo on its detail page, with add / change / remove right there —
// no need to open the full edit form just to attach a picture.
export function ItemPhoto({
  itemId,
  imageUrl,
  name,
  group,
}: {
  itemId: string;
  imageUrl: string | null;
  name: string;
  group: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const save = useSetItemImage(itemId);
  const busy = uploading || save.isPending;

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      // Native fetch so the multipart boundary is set (see ImageUpload).
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Upload failed");
      save.mutate(data.url as string);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="w-full shrink-0 space-y-2 sm:w-44">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="group relative flex h-44 w-full items-center justify-center overflow-hidden rounded-lg border bg-muted sm:size-44"
        title={imageUrl ? "Change image" : "Add image"}
      >
        {imageUrl ? (
          <Image src={imageUrl} alt={name} fill sizes="176px" className="object-cover" unoptimized />
        ) : (
          <ItemArt name={name} group={group} className="p-8" />
        )}
        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-black/55 py-1.5 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <ImagePlus className="size-3.5" />
          {imageUrl ? "Change image" : "Add image"}
        </span>
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/60">
            <Loader2 className="size-5 animate-spin" />
          </span>
        )}
      </button>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus className="size-4" />
          {imageUrl ? "Change" : "Add image"}
        </Button>
        {imageUrl && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => save.mutate(null)}
            aria-label="Remove image"
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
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
