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
  return (
    <div className="grid min-w-0 grid-rows-subgrid row-span-3 px-5 py-4 transition-colors duration-150 hover:bg-[#FAFAF8] motion-reduce:transition-none">
      <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.04em] text-stone-500">
        {label}
      </p>
      <p className="mt-2 text-[28px] font-semibold leading-none tracking-tight text-stone-900 tabular-nums wrap-anywhere sm:text-[32px]">
        {loading ? (
          <span className="inline-block h-8 w-12 motion-safe:animate-pulse bg-stone-200/70" />
        ) : (
          value
        )}
      </p>
      {hint ? <p className="mt-1.5 text-xs text-stone-500">{hint}</p> : null}
    </div>
  );
}
