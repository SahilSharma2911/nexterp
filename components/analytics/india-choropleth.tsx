"use client";

import { useMemo, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
// State outlines follow India's official boundaries (incl. full J&K/Ladakh).
// Source: datameet/maps state boundaries, simplified (~3 km) for the web.
import geo from "@/lib/geo/india-states.geo.json";

// Normalise a state name for matching (Dealer.state free-text ↔ map name).
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
// Fold spelling variants onto the official-map (datameet) state names, so a
// dealer's free-text state still matches the correct shape.
const ALIAS: Record<string, string> = {
  orissa: "odisha",
  odisha: "odisha",
  uttaranchal: "uttarakhand",
  uttarakhand: "uttarakhand",
  pondicherry: "puducherry",
  puducherry: "puducherry",
  delhi: "nctofdelhi",
  newdelhi: "nctofdelhi",
  nctofdelhi: "nctofdelhi",
  jammuandkashmir: "jammukashmir",
  jammukashmir: "jammukashmir",
  arunachalpradesh: "arunanchalpradesh",
  arunanchalpradesh: "arunanchalpradesh",
  andamanandnicobar: "andamannicobarisland",
  damananddiu: "damandiu",
  dadraandnagarhaveli: "dadaranagarhavelli",
  // Telangana is its own state on the official map (no longer folded into AP).
};
const key = (s: string) => {
  const n = norm(s);
  return ALIAS[n] ?? n;
};

const W = 480;
const H = 520;

export type ChoroItem = { state: string; value: number; href?: string };

export function IndiaChoropleth({
  items,
  valueLabel = "",
  className,
}: {
  items: ChoroItem[];
  valueLabel?: string;
  className?: string;
}) {
  const [hover, setHover] = useState<{ x: number; y: number; name: string; value: number } | null>(
    null,
  );

  const { shapes, max } = useMemo(() => {
    const fc = geo as unknown as FeatureCollection<Geometry, { name: string }>;
    const proj = geoMercator().fitSize([W, H], fc);
    const path = geoPath(proj);
    const byState = new Map<string, number>();
    for (const it of items) byState.set(key(it.state), (byState.get(key(it.state)) ?? 0) + it.value);
    const max = Math.max(1, ...items.map((i) => i.value));
    const shapes = fc.features.map((f: Feature<Geometry, { name: string }>, i) => ({
      id: i,
      name: f.properties.name,
      d: path(f) ?? "",
      value: byState.get(key(f.properties.name)) ?? 0,
    }));
    return { shapes, max };
  }, [items]);

  return (
    <div className={className}>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
          {shapes.map((s) => {
            const t = s.value / max; // 0..1 intensity
            const fill =
              s.value === 0
                ? "var(--muted)"
                : `color-mix(in srgb, var(--primary) ${Math.round(18 + t * 72)}%, transparent)`;
            return (
              <path
                key={s.id}
                d={s.d}
                fill={fill}
                stroke="var(--background)"
                strokeWidth={0.6}
                className="cursor-pointer transition-[stroke] hover:stroke-primary"
                onMouseEnter={(e) => {
                  const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setHover({
                    x: e.clientX - r.left,
                    y: e.clientY - r.top,
                    name: s.name,
                    value: s.value,
                  });
                }}
                onMouseMove={(e) => {
                  const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setHover((h) => (h ? { ...h, x: e.clientX - r.left, y: e.clientY - r.top } : h));
                }}
                onMouseLeave={() => setHover(null)}
              />
            );
          })}
        </svg>
        {hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2 py-1 text-xs shadow-md"
            style={{ left: hover.x, top: hover.y - 6 }}
          >
            <span className="font-medium">{hover.name}</span>
            <span className="ml-2 tabular-nums text-muted-foreground">
              {hover.value} {valueLabel}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
