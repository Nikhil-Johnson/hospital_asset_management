import type { LucideIcon } from "lucide-react";

export type StatTone = "primary" | "slate" | "warning" | "critical";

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
    <div className="px-4 py-5 lg:px-6 lg:first:pl-0 lg:last:pr-0">
      <p className="text-xs font-medium text-stone-600">{label}</p>
      <p className="mt-1.5 text-3xl font-semibold tracking-tight text-stone-900 tabular-nums">
        {loading ? (
          <span className="inline-block h-8 w-12 animate-pulse bg-stone-200/70" />
        ) : (
          value
        )}
      </p>
      {hint ? <p className="mt-1 text-xs text-stone-500">{hint}</p> : null}
    </div>
  );
}
