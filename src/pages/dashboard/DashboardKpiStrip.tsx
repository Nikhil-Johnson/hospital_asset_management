import { ChevronRight } from "lucide-react";

export type DashboardKpiMetric = {
  key: string;
  label: string;
  value: number;
  hint: string;
  hintTone?: "danger" | "muted";
  onClick: () => void;
};

export function DashboardKpiStrip({
  metrics,
  loading,
}: {
  metrics: DashboardKpiMetric[];
  loading: boolean;
}) {
  const oddCount = metrics.length % 2 === 1;

  return (
    <section
      aria-label="Key metrics"
      style={{ maxWidth: metrics.length < 4 ? `${metrics.length * 17}rem` : undefined }}
      className="w-full overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
    >
      <div className="grid grid-cols-1 gap-px bg-stone-200/75 sm:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
        {metrics.map((metric, index) => (
          <button
            key={metric.key}
            type="button"
            onClick={metric.onClick}
            className={`group relative flex min-w-0 flex-col bg-white py-4 pr-10 pl-5 text-left motion-safe:transition-colors motion-safe:duration-150 hover:bg-[#FAFAF8] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#115E59] motion-reduce:transition-none ${
              oddCount && index === metrics.length - 1 ? "sm:col-span-2 lg:col-span-1" : ""
            }`}
          >
            <span className={`flex items-end text-[11px] leading-4 font-semibold tracking-[0.08em] text-[#666A6E] uppercase ${metrics.length >= 4 ? "lg:max-xl:min-h-8" : ""}`}>
              {metric.label}
            </span>
            {loading ? (
              <span
                aria-hidden="true"
                className="mt-2 block h-8 w-12 motion-safe:animate-pulse bg-stone-200/60 motion-reduce:animate-none"
              />
            ) : (
              <span className="mt-1.5 block text-[30px] leading-10 font-bold tracking-[-0.02em] whitespace-nowrap text-[#141517] tabular-nums sm:text-[32px]">
                {metric.value}
              </span>
            )}
            {loading ? (
              <span
                aria-hidden="true"
                className="mt-2 block h-3 w-20 motion-safe:animate-pulse bg-stone-200/50 motion-reduce:animate-none"
              />
            ) : (
              <span
                className={`mt-1.5 block text-[12px] leading-snug ${
                  metric.hintTone === "danger" ? "font-medium text-[#B91C1C]" : "text-[#666A6E]"
                }`}
              >
                {metric.hint}
              </span>
            )}
            <ChevronRight
              aria-hidden="true"
              className="absolute top-1/2 right-4 size-4 -translate-y-1/2 text-[#8A8D90] motion-safe:transition-[translate,color] motion-safe:duration-150 group-hover:translate-x-0.5 group-hover:text-[#0B6B5F] motion-reduce:transition-none"
            />
          </button>
        ))}
      </div>
    </section>
  );
}
