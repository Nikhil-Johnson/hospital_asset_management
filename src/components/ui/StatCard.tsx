import type { LucideIcon } from "lucide-react";

export type StatTone = "primary" | "slate" | "warning" | "critical" | "success";

export function StatCard({
  label,
  value,
  hint,
  loading = false,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon?: LucideIcon;
  tone?: StatTone;
  loading?: boolean;
}) {
  // Inter tabular digits occupy about two thirds of an em. Fit the full amount to the cell.
  const valueSize = 150 / Math.max(1, String(value).length);
  return (
    <div className="@container flex min-w-0 flex-col gap-1.5 bg-white p-4 xl:px-5 transition-colors duration-150 hover:bg-[#FAFAF8] motion-reduce:transition-none">
      <p className="flex items-end text-[11px] leading-4 font-medium uppercase tracking-[0.04em] text-stone-500 @max-[9rem]:min-h-8">
        {label}
      </p>
      <p
        className="flex min-w-0 items-center text-[32px] leading-10 font-semibold tracking-tight whitespace-nowrap text-stone-900 tabular-nums"
        style={{ fontSize: `min(2rem, ${valueSize}cqi)` }}
      >
        {loading ? (
          <span className="inline-block h-8 w-12 motion-safe:animate-pulse bg-stone-200/70" />
        ) : (
          value
        )}
      </p>
      {hint ? <p className="text-xs text-stone-500">{hint}</p> : null}
    </div>
  );
}
