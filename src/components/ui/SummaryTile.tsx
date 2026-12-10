type SummaryTone = "clinical" | "warning" | "danger" | "success" | "neutral";

const TONES: Record<SummaryTone, string> = {
  clinical: "text-clinical-700 bg-clinical-50 ring-clinical-100",
  warning: "text-amber-700 bg-amber-50 ring-amber-100",
  danger: "text-rose-700 bg-rose-50 ring-rose-100",
  success: "text-emerald-700 bg-emerald-50 ring-emerald-100",
  neutral: "text-slate-600 bg-slate-100 ring-slate-200",
};

export function SummaryTile({
  label,
  value,
  hint,
  tone = "clinical",
}: {
  label: string;
  value: number | string;
  hint: string;
  tone?: SummaryTone;
}) {
  const compact = String(value).length <= 6;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        {compact ? (
          <span
            className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ring-1 ring-inset ${TONES[tone]}`}
          >
            {value}
          </span>
        ) : null}
      </div>
      <p className="mt-2 truncate text-2xl font-bold text-slate-900" title={String(value)}>
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>
    </div>
  );
}
