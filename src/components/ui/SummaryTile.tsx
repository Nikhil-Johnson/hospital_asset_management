import { StatCard } from "./StatCard";

type SummaryTone = "clinical" | "warning" | "danger" | "success" | "neutral";

export function SummaryTile({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number | string;
  hint: string;
  tone?: SummaryTone;
}) {
  const status = tone === "danger" ? "critical"
    : tone === "warning" || tone === "success" ? tone : undefined;
  return <StatCard label={label} value={value} hint={hint} tone={status} />;
}
