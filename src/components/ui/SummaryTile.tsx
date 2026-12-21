type SummaryTone = "clinical" | "warning" | "danger" | "success" | "neutral";

export function SummaryTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint: string;
  tone?: SummaryTone;
}) {
  return (
    <div className="px-4 py-5 lg:px-6 lg:first:pl-0 lg:last:pr-0">
      <p className="text-xs font-medium text-stone-600">{label}</p>
      <p className="mt-1.5 text-3xl font-semibold tracking-tight text-stone-900 tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-stone-500">{hint}</p>
    </div>
  );
}
