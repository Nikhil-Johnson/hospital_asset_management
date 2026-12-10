import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";

export type StatTone = "clinical" | "amber" | "rose" | "slate" | "violet";

const TONES: Record<StatTone, { icon: string; value: string }> = {
  clinical: { icon: "bg-clinical-50 text-clinical-700 ring-clinical-100", value: "text-slate-900" },
  amber: { icon: "bg-amber-50 text-amber-700 ring-amber-100", value: "text-amber-900" },
  rose: { icon: "bg-rose-50 text-rose-700 ring-rose-100", value: "text-rose-900" },
  slate: { icon: "bg-slate-100 text-slate-600 ring-slate-200", value: "text-slate-900" },
  violet: { icon: "bg-violet-50 text-violet-700 ring-violet-100", value: "text-violet-900" },
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "clinical",
  loading = false,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: LucideIcon;
  tone?: StatTone;
  loading?: boolean;
}) {
  const styles = TONES[tone];

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p className={`mt-2 text-3xl font-semibold tabular-nums ${styles.value}`}>
            {loading ? <span className="inline-block h-8 w-12 animate-pulse rounded bg-slate-200" /> : value}
          </p>
          {hint ? <p className="mt-1 truncate text-xs text-slate-500">{hint}</p> : null}
        </div>
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ring-1 ring-inset ${styles.icon}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
    </Card>
  );
}
