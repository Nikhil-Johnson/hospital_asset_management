import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import { buildPmModel } from "@/pages/dashboard/dashboardModel";

export function MaintenanceCard({
  data,
  loading,
}: {
  data: DashboardOverviewData;
  loading: boolean;
}) {
  const { items } = useMemo(() => buildPmModel(data), [data]);
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const slices = items
    .filter((item) => item.count > 0)
    .map((item) => ({ label: item.label, value: item.count, color: item.color }));
  const chartData = slices.length > 0
    ? slices
    : [{ label: "No maintenance visits", value: 1, color: "#ECECE8" }];
  const summary = items.map((item) => `${item.label}: ${item.count}`).join(", ");

  return (
    <section aria-label="Maintenance" className="overview-card h-full lg:p-7">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-serif text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141517] lg:text-[28px]">
          Maintenance
        </h2>
        <Link
          to="/pm"
          className="group inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-[#0B6B5F] underline-offset-4 motion-safe:transition-colors motion-safe:duration-150 hover:text-[#085249] hover:underline"
        >
          View schedule
          <ArrowUpRight
            aria-hidden="true"
            className="size-3.5 motion-safe:transition-transform motion-safe:duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </Link>
      </header>

      {loading ? (
        <div
          role="status"
          aria-label="Loading maintenance schedule"
          className="flex flex-1 flex-col items-center justify-center gap-6 py-4 @min-[400px]:flex-row @min-[400px]:gap-5 @min-[450px]:gap-7"
        >
          <div className="size-44 shrink-0 motion-safe:animate-pulse rounded-full border-[22px] border-stone-200/60 motion-reduce:animate-none @min-[400px]:size-40 @min-[450px]:size-48" />
          <div className="w-full max-w-[15rem] space-y-4 @min-[400px]:w-auto @min-[400px]:max-w-none @min-[400px]:flex-1">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="h-3.5 w-full motion-safe:animate-pulse bg-stone-200/50 motion-reduce:animate-none" />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 py-2 @min-[400px]:flex-row @min-[400px]:gap-5 @min-[450px]:gap-7">
          <div
            className="relative size-44 shrink-0 @min-[400px]:size-40 @min-[450px]:size-48"
            role="img"
            aria-label={`Maintenance visits: ${summary || "none"}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="66%"
                  outerRadius="94%"
                  startAngle={90}
                  endAngle={-270}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.label} fill={entry.color} />
                  ))}
                </Pie>
                {slices.length > 0 ? (
                  <Tooltip
                    allowEscapeViewBox={{ x: true, y: true }}
                    isAnimationActive={false}
                    contentStyle={{
                      fontSize: 12,
                      border: "1px solid #E6E5E0",
                      borderRadius: 8,
                      padding: "4px 8px",
                    }}
                  />
                ) : null}
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <strong className="text-[36px] leading-none font-semibold tracking-[-0.02em] text-[#141517] tabular-nums">
                {total}
              </strong>
              <span className="mt-1.5 text-[13px] text-[#666A6E]">visits</span>
            </div>
          </div>

          <ul className="w-full min-w-0 max-w-[15rem] text-[13px] text-[#2C2E30] @min-[400px]:w-auto @min-[400px]:max-w-none @min-[400px]:flex-1">
            {items.map((item) => (
              <li
                key={item.label}
                className="flex items-center gap-2.5 border-b border-[#EFEEE9] py-2 first:pt-0 last:border-b-0 last:pb-0"
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: item.color }}
                />
                <span className="min-w-0">{item.label}</span>
                <span className="ml-auto pl-4 font-semibold text-[#141517] tabular-nums">
                  {item.count}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
