"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { History, X } from "lucide-react";
import { Button } from "@/components/ui/button";

// Local autosave for react-hook-form forms. As the user edits, the form's values
// are saved to the browser (debounced). After a power cut / crash / accidental
// close, reopening the form offers to restore the unsaved work. The draft is
// cleared on a successful submit. Per-browser; never leaves the device.
export function useFormDraft<T extends FieldValues>(
  key: string,
  form: UseFormReturn<T>,
  opts: { enabled?: boolean } = {},
): { bar: ReactNode; clear: () => void } {
  const enabled = opts.enabled ?? true;
  const storageKey = `nexterp:draft:${key}`;
  const [available, setAvailable] = useState(false);
  const draftRef = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Read any saved draft once on mount.
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        draftRef.current = JSON.parse(raw) as T;
        setAvailable(true);
      }
    } catch {
      /* ignore corrupt draft */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist on user edits (debounced). Gated on isDirty so the initial render /
  // a programmatic reset never overwrites a saved draft before the user acts.
  useEffect(() => {
    if (!enabled) return;
    const sub = form.watch((values, info) => {
      if (!info?.name) return; // programmatic (mount / reset) — skip
      if (!form.formState.isDirty) return; // only once the user has edited
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(values));
        } catch {
          /* quota / serialisation — best effort */
        }
      }, 600);
    });
    return () => {
      sub.unsubscribe();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enabled, form, storageKey]);

  const clear = () => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
    setAvailable(false);
  };

  const restore = () => {
    if (draftRef.current) form.reset(draftRef.current);
    setAvailable(false);
  };

  const bar = available ? (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm">
      <span className="flex items-center gap-2">
        <History className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        Unsaved work from a previous session was found — restore it?
      </span>
      <span className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={restore}>
          Restore
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={clear}>
          <X className="size-4" /> Discard
        </Button>
      </span>
    </div>
  ) : null;

  return { bar, clear };
}
