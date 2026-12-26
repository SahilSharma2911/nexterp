import { coverageMeta } from "./coverage-meta";

type Row = {
  component: string;
  startDate: string;
  expiryDate: string;
  status: string;
  months: number;
  kmLimit: number | null;
};

// A Gantt-style overview: a year axis across the top, one coloured bar per
// coverage spanning its active window, and a legend. Pure/server — positions
// are plain percentages of the overall date range.
export function WarrantyTimeline({ coverages }: { coverages: Row[] }) {
  if (coverages.length === 0)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No coverage to plot.
      </p>
    );

  const starts = coverages.map((c) => new Date(c.startDate).getTime());
  const ends = coverages.map((c) => new Date(c.expiryDate).getTime());
  const minYear = new Date(Math.min(...starts)).getFullYear();
  const maxYear = new Date(Math.max(...ends)).getFullYear();
  const rangeStart = new Date(minYear, 0, 1).getTime();
  const rangeEnd = new Date(maxYear + 1, 0, 1).getTime();
  const span = rangeEnd - rangeStart || 1;
  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y++) years.push(y);

  const pct = (t: number) => ((t - rangeStart) / span) * 100;

  return (
    <div className="space-y-3">
      {/* Year axis */}
      <div className="flex pl-[168px] text-[11px] text-muted-foreground">
        {years.map((y) => (
          <div
            key={y}
            className="shrink-0 border-l border-dashed pl-1"
            style={{ width: `${100 / years.length}%` }}
          >
            {y}
          </div>
        ))}
      </div>

      {/* Bars */}
      <div className="space-y-2.5">
        {coverages.map((c) => {
          const m = coverageMeta(c.component);
          const left = pct(new Date(c.startDate).getTime());
          const right = pct(new Date(c.expiryDate).getTime());
          const width = Math.max(2, right - left);
          return (
            <div key={c.component} className="flex items-center gap-2">
              <div className="w-[160px] shrink-0">
                <p className="truncate text-xs font-medium">{m.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {c.months % 12 === 0 ? `${c.months / 12} Years` : `${c.months} mo`}
                  {c.kmLimit ? ` / ${c.kmLimit.toLocaleString("en-IN")} km` : " / Unlimited"}
                </p>
              </div>
              <div className="relative h-6 flex-1 rounded bg-muted/40">
                {/* year gridlines */}
                {years.map((_, i) => (
                  <span
                    key={i}
                    className="absolute top-0 h-full border-l border-dashed border-border/60"
                    style={{ left: `${(i / years.length) * 100}%` }}
                  />
                ))}
                <div
                  className={`absolute top-0.5 flex h-5 items-center rounded px-2 ${m.bar}`}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${m.name} · ${new Date(c.startDate).toLocaleDateString()} → ${new Date(c.expiryDate).toLocaleDateString()}`}
                >
                  <span className="truncate text-[10px] font-medium text-white">
                    {c.status === "ACTIVE" ? "Active" : c.status}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-2">
        {coverages.map((c) => {
          const m = coverageMeta(c.component);
          return (
            <span key={c.component} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className={`size-2 rounded-sm ${m.bar}`} />
              {m.name}
            </span>
          );
        })}
      </div>
    </div>
  );
}
