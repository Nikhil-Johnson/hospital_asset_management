import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import type { MiniStat, ProgressItem } from "@/pages/dashboard/dashboardModel";
import {
  CHART_COLORS,
  CHART_RULE,
  buildAssetModel,
  buildCalibrationModel,
  buildPmModel,
  buildProcurementModel,
  buildSpareModel,
  buildTicketModel,
  buildTransferModel,
  buildUtilizationModel,
} from "@/pages/dashboard/dashboardModel";
import { formatCurrency } from "@/lib/format";

const axisTick = { fontSize: 11, fill: "#78716C" } as const;

const tickLine = false as const;

const STAT_TONES: Record<NonNullable<MiniStat["tone"]>, string> = {
  neutral: "text-stone-900",
  primary: "text-[#115E59]",
  accent: "text-stone-700",
  warning: "text-[#B45309]",
  danger: "text-[#B91C1C]",
};

const tooltipStyle = {
  borderRadius: 4,
  border: `1px solid ${CHART_RULE}`,
  borderColor: CHART_RULE,
  fontSize: 12,
  color: "#1C1917",
  boxShadow: "0 18px 40px -32px rgba(28,25,34,0.55)",
} as const;

const tooltipLabelStyle = { fontSize: 11, color: "#78716C" } as const;

/* Editorial section frame */

function InlineStats({ stats }: { stats: MiniStat[] }) {
  if (stats.length === 0) return null;

  return (
    <dl className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-stone-500">
      {stats.map((stat, index) => (
        <div key={stat.label} className="flex items-baseline gap-1.5">
          {index > 0 ? (
            <span className="mr-1 text-stone-300" aria-hidden="true">
              ·
            </span>
          ) : null}
          <dt className="sr-only">{stat.label}</dt>
          <dd className="flex items-baseline gap-1.5">
            <span className={`font-semibold tabular-nums ${STAT_TONES[stat.tone ?? "neutral"]}`}>{stat.value}</span>
            <span>{stat.label}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function WidgetSection({
  title,
  description,
  stats = [],
  children,
  className = "",
}: {
  title: string;
  description?: string;
  stats?: MiniStat[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border-t border-stone-200 py-6 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-2">
        <div className="min-w-0 max-w-2xl">
          <h2 className="font-serif text-lg font-semibold tracking-tight text-stone-900">{title}</h2>
          {description ? <p className="mt-1 text-xs leading-relaxed text-stone-500">{description}</p> : null}
        </div>
        <InlineStats stats={stats} />
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ChartLegend({ items }: { items: Array<{ label: string; type: "bar" | "line"; color: string }> }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-stone-600">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          {item.type === "bar" ? (
            <span className="h-2 w-2" style={{ backgroundColor: item.color }} aria-hidden="true" />
          ) : (
            <span className="inline-flex items-center" aria-hidden="true">
              <span className="h-px w-2" style={{ backgroundColor: item.color }} />
              <span
                className="size-1.5 rounded-full border bg-[#FAFAF8]"
                style={{ borderColor: item.color }}
              />
              <span className="h-px w-2" style={{ backgroundColor: item.color }} />
            </span>
          )}
          {item.label}
        </span>
      ))}
    </div>
  );
}

function SubHeading({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-500">{children}</p>
  );
}

function LoadingBlock({ height = 200 }: { height?: number }) {
  return (
    <div className="space-y-3">
      <div className="animate-pulse bg-stone-200/50" style={{ height }} />
      <div className="flex gap-6">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-3 w-16 animate-pulse bg-stone-200/50" />
        ))}
      </div>
    </div>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="grid h-[200px] place-items-center border-t border-stone-100 text-xs text-stone-500">
      {message}
    </div>
  );
}

function ProgressList({ items }: { items: ProgressItem[] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const percent = total > 0 ? Math.round((item.count / total) * 100) : 0;
        return (
          <div key={item.key}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-baseline gap-2 text-stone-600">
                <span
                  className="size-1.5 shrink-0 translate-y-[-1px] rounded-full"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="shrink-0 tabular-nums text-stone-500">
                <span className="font-semibold text-stone-900">{item.count}</span>
                <span className="ml-1.5 text-[10px]">{percent}%</span>
              </span>
            </div>
            <div className="mt-1 h-[3px] bg-stone-100">
              <div
                className="h-full"
                style={{ width: `${percent}%`, backgroundColor: item.color }}
                aria-hidden="true"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* Utilization */

export function UtilizationWidget({
  data,
  loading,
}: {
  data: DashboardOverviewData;
  loading: boolean;
  className?: string;
}) {
  const model = buildUtilizationModel(data);

  return (
    <WidgetSection
      title="Daily utilization"
      description="Shift-wise operating hours and case or scan counts."
      stats={model.stats}
    >
      {loading ? (
        <LoadingBlock height={240} />
      ) : model.daily.length === 0 ? (
        <EmptyChart message="No shift utilization has been logged yet." />
      ) : (
        <>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={model.daily} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART_RULE} strokeDasharray="2 4" />
                <XAxis
                  dataKey="day"
                  tick={axisTick}
                  tickLine={tickLine}
                  axisLine={{ stroke: CHART_RULE }}
                  dy={4}
                />
                <YAxis
                  yAxisId="hours"
                  tick={axisTick}
                  tickLine={tickLine}
                  axisLine={false}
                  allowDecimals={false}
                  width={34}
                />
                <YAxis
                  yAxisId="cases"
                  orientation="right"
                  tick={axisTick}
                  tickLine={tickLine}
                  axisLine={false}
                  allowDecimals={false}
                  width={34}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  cursor={{ fill: "rgba(120,113,108,0.07)" }}
                />
                <Bar
                  yAxisId="hours"
                  dataKey="hours"
                  name="Operating hours"
                  fill={CHART_COLORS.primary}
                  radius={[0, 0, 0, 0]}
                  maxBarSize={18}
                />
                <Line
                  yAxisId="cases"
                  type="monotone"
                  dataKey="cases"
                  name="Cases / scans"
                  stroke={CHART_COLORS.amber}
                  strokeWidth={1.5}
                  dot={{ r: 3, fill: "#FAFAF8", stroke: CHART_COLORS.amber, strokeWidth: 1.5 }}
                  activeDot={{ r: 4, fill: "#FAFAF8", stroke: CHART_COLORS.amber, strokeWidth: 1.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <ChartLegend
            items={[
              { label: "Operating hours", type: "bar", color: CHART_COLORS.primary },
              { label: "Cases / scans", type: "line", color: CHART_COLORS.amber },
            ]}
          />
        </>
      )}
    </WidgetSection>
  );
}

/* Asset registry */

export function AssetsWidget({
  data,
  departmentNames,
  loading,
}: {
  data: DashboardOverviewData;
  departmentNames: Map<string, string>;
  loading: boolean;
}) {
  const model = buildAssetModel(data.assets, departmentNames);

  return (
    <WidgetSection
      title="Asset registry"
      description="Operational status split and department distribution."
      stats={model.stats}
    >
      {loading ? (
        <LoadingBlock height={200} />
      ) : model.byDepartment.length === 0 ? (
        <EmptyChart message="No assets are registered in this scope yet." />
      ) : (
        <>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={model.byDepartment}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
              >
                <XAxis type="number" tick={axisTick} tickLine={tickLine} axisLine={false} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={116}
                  tick={axisTick}
                  tickLine={tickLine}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  cursor={{ fill: "rgba(120,113,108,0.07)" }}
                  formatter={(value) => [String(value), "Assets"]}
                />
                <Bar dataKey="count" name="Assets" fill={CHART_COLORS.primary} maxBarSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-xs text-stone-600">
            {model.statuses
              .filter((status) => status.count > 0)
              .map((status) => (
                <span key={status.key} className="inline-flex items-baseline gap-1.5">
                  <span
                    className="size-1.5 shrink-0 translate-y-[-1px] rounded-full"
                    style={{ backgroundColor: status.color }}
                    aria-hidden="true"
                  />
                  {status.label}
                  <span className="font-semibold tabular-nums text-stone-900">{status.count}</span>
                </span>
              ))}
          </div>
        </>
      )}
    </WidgetSection>
  );
}

/* Preventive maintenance and calibration */

export function MaintenanceWidget({
  data,
  showCalibration,
  loading,
}: {
  data: DashboardOverviewData;
  showCalibration: boolean;
  loading: boolean;
}) {
  const pm = buildPmModel(data.pmSchedules);
  const calibration = buildCalibrationModel(data.calibrations);

  return (
    <WidgetSection
      title={showCalibration ? "Preventive maintenance and calibration" : "Preventive maintenance"}
      description="Schedule status distribution and calibration due windows for the assets in your scope."
      stats={pm.stats}
    >
      {loading ? (
        <LoadingBlock height={190} />
      ) : (
        <div className="space-y-5">
          <div className="space-y-2.5">
            <SubHeading>PM schedules</SubHeading>
            <ProgressList items={pm.items} />
          </div>
          {showCalibration ? (
            <div className="space-y-2.5 border-t border-stone-200 pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <SubHeading>Calibration certificates</SubHeading>
                <InlineStats stats={calibration.stats} />
              </div>
              {data.calibrations.length === 0 ? (
                <p className="text-xs text-stone-500">No calibration records in this scope yet.</p>
              ) : (
                <ProgressList items={calibration.items} />
              )}
            </div>
          ) : null}
        </div>
      )}
    </WidgetSection>
  );
}

/* Breakdown service calls */

export function TicketsWidget({ data, loading }: { data: DashboardOverviewData; loading: boolean }) {
  const model = buildTicketModel(data.tickets);

  return (
    <WidgetSection
      title="Breakdown service calls"
      description="Open calls by priority and current workflow status."
      stats={model.stats}
    >
      {loading ? (
        <LoadingBlock height={190} />
      ) : (
        <div className="space-y-5">
          {model.openTotal === 0 ? (
            <EmptyChart message="No open service calls in this scope." />
          ) : (
            <>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={model.priority} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART_RULE} strokeDasharray="2 4" />
                    <XAxis
                      dataKey="label"
                      tick={axisTick}
                      tickLine={tickLine}
                      axisLine={{ stroke: CHART_RULE }}
                      dy={4}
                    />
                    <YAxis tick={axisTick} tickLine={tickLine} axisLine={false} allowDecimals={false} width={34} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                      cursor={{ fill: "rgba(120,113,108,0.07)" }}
                      formatter={(value) => [String(value), "Open calls"]}
                    />
                    <Bar dataKey="count" name="Open calls" maxBarSize={44}>
                      {model.priority.map((entry, index) => (
                        <Cell
                          key={entry.label}
                          fill={
                            index === 0
                              ? CHART_COLORS.crimson
                              : index === 1
                                ? CHART_COLORS.amber
                                : CHART_COLORS.slate
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ChartLegend
                items={model.priority.map((entry, index) => ({
                  label: entry.label,
                  type: "bar" as const,
                  color:
                    index === 0
                      ? CHART_COLORS.crimson
                      : index === 1
                        ? CHART_COLORS.amber
                        : CHART_COLORS.slate,
                }))}
              />
            </>
          )}
          <div className="space-y-2.5">
            <SubHeading>Open status breakdown</SubHeading>
            <ProgressList items={model.statuses} />
          </div>
        </div>
      )}
    </WidgetSection>
  );
}

/* Indents and procurement */

export function ProcurementWidget({
  data,
  showValue,
  loading,
}: {
  data: DashboardOverviewData;
  showValue: boolean;
  loading: boolean;
}) {
  const model = buildProcurementModel(data.indents, data.purchaseOrders);
  const stats = model.stats.map((stat) => {
    if (stat.label !== "PO value") return stat;
    return showValue
      ? { ...stat, value: formatCurrency(model.totalPoValue) }
      : { label: stat.label, value: "Restricted", tone: "neutral" as const };
  });

  return (
    <WidgetSection
      title="Indents and procurement"
      description="Approval pipeline across every indent in your scope."
      stats={stats}
    >
      {loading ? (
        <LoadingBlock height={170} />
      ) : (
        <div className="space-y-2.5">
          <SubHeading>Indent pipeline</SubHeading>
          <ProgressList items={model.items} />
        </div>
      )}
    </WidgetSection>
  );
}

/* Spares */

export function SparesWidget({ data, loading }: { data: DashboardOverviewData; loading: boolean }) {
  const model = buildSpareModel(data.spares);
  const chartData = model.items.map((item) => ({
    name: item.name,
    stock: item.stock,
    reorder: item.reorder,
  }));

  return (
    <WidgetSection
      title="Spares stock health"
      description="Current stock against reorder level for the six lowest SKUs."
      stats={model.stats}
    >
      {loading ? (
        <LoadingBlock height={190} />
      ) : chartData.length === 0 ? (
        <EmptyChart message="No spare parts are catalogued yet." />
      ) : (
        <>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART_RULE} strokeDasharray="2 4" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#78716C" }}
                  tickLine={tickLine}
                  axisLine={{ stroke: CHART_RULE }}
                  interval={0}
                  dy={4}
                />
                <YAxis tick={axisTick} tickLine={tickLine} axisLine={false} allowDecimals={false} width={34} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  cursor={{ fill: "rgba(120,113,108,0.07)" }}
                />
                <Bar dataKey="stock" name="Stock on hand" fill={CHART_COLORS.primary} maxBarSize={14} />
                <Bar dataKey="reorder" name="Reorder level" fill={CHART_COLORS.steel} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ChartLegend
            items={[
              { label: "Stock on hand", type: "bar", color: CHART_COLORS.primary },
              { label: "Reorder level", type: "bar", color: CHART_COLORS.steel },
            ]}
          />
        </>
      )}
    </WidgetSection>
  );
}

/* Transfers and condemnation */

export function TransfersWidget({ data, loading }: { data: DashboardOverviewData; loading: boolean }) {
  const model = buildTransferModel(data.transfers, data.decommissions);

  return (
    <WidgetSection
      title="Transfers and condemnation"
      description="Handover and receipt progress plus the condemnation to disposal pipeline."
      stats={model.stats}
      className="border-b border-stone-200"
    >
      {loading ? (
        <LoadingBlock height={190} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-8">
          <div className="space-y-2.5">
            <SubHeading>Asset transfers</SubHeading>
            <ProgressList items={model.transferItems} />
          </div>
          <div className="space-y-2.5 border-t border-stone-200 pt-4 sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0">
            <SubHeading>Condemnation and disposal</SubHeading>
            <ProgressList items={model.decommissionItems} />
          </div>
        </div>
      )}
    </WidgetSection>
  );
}
