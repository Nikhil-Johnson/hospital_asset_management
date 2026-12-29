import { usePieHover } from "@/components/ui/ChartTooltip";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Gauge } from "lucide-react";
import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import {
  buildAssetHealthModel,
  buildAssetModel,
  buildCalibrationModel,
  buildPmModel,
  type AssetExpirySummary,
  type AssetHealthModel,
} from "./dashboardModel";

type Props = { data: DashboardOverviewData; loading: boolean };
type Breakdown = {
  label: string;
  count: number;
  departments: { id: string; name: string; count: number; codes?: string[] }[];
};

function percent(count: number, total: number) {
  return total ? Math.round(count * 100 / total) : 0;
}

function useBreakdown(items: Breakdown[], total: number, preferRoom = false) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(undefined);
  const [index, setIndex] = useState<number | null>(null);
  const [above, setAbove] = useState(true);
  const item = index === null ? null : items[index];
  const cancel = () => window.clearTimeout(timer.current);
  const close = () => { cancel(); setIndex(null); };
  const leave = () => {
    cancel();
    timer.current = window.setTimeout(close, 140);
  };
  function show(i: number) {
    cancel();
    const rect = group.current?.getBoundingClientRect();
    if (rect) {
      setAbove(
        preferRoom
          ? rect.top > window.innerHeight - rect.bottom
          : rect.top > Math.min(340, window.innerHeight - rect.bottom + 56),
      );
    }
    setIndex(i);
  }

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!group.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      cancel();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const trigger = (i: number) => ({
    onMouseEnter: () => show(i),
    onMouseLeave: leave,
    onFocus: () => show(i),
    onBlur: leave,
    onClick: () => show(i),
    "aria-describedby": index === i ? id : undefined,
  });

  const popup = (
    <div
      id={id}
      role="tooltip"
      inert={!item}
      onMouseEnter={cancel}
      onMouseLeave={leave}
      className={`overview-glass absolute left-1/2 z-20 max-h-[min(16rem,40vh)] w-72 max-w-full -translate-x-1/2 overflow-auto p-4 text-xs transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        above ? "bottom-full mb-2" : "top-full mt-2"
      } ${item ? "opacity-100" : "pointer-events-none translate-y-1 opacity-0"}`}
    >
      {item && <>
        <div className="flex justify-between gap-3 font-semibold">
          {item.label}<span>{item.count} &middot; {percent(item.count, total)}%</span>
        </div>
        {item.departments.map(d => (
          <div key={d.id} className="mt-2 border-t border-stone-200/80 pt-2">
            <div className="flex justify-between gap-3 text-stone-700">
              {d.name}<strong>{d.count}</strong>
            </div>
            {d.codes && <p className="mt-1 text-[11px] text-stone-500 wrap-anywhere">{d.codes.join(", ")}</p>}
          </div>
        ))}
      </>}
    </div>
  );
  return { group, index, trigger, popup };
}

function Heading({ title, to, link }: { title: string; to: string; link: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-serif text-xl font-semibold tracking-tight">{title}</h2>
      <Link className="overview-link" to={to}>{link}</Link>
    </div>
  );
}

const microLabel = "text-[11px] leading-tight font-semibold tracking-[0.08em] text-[#666A6E] uppercase";

function statusCountClass(tone: "neutral" | "warning" | "danger", count: number) {
  if (count === 0) return "text-[#8A8D90]";
  if (tone === "warning") return "text-[#B45309]";
  if (tone === "danger") return "text-[#B91C1C]";
  return "text-[#141517]";
}

function expiryHint(summary: AssetExpirySummary): { text: string; muted: boolean } {
  if (summary.dated === 0) return { text: "No dates recorded", muted: true };
  if (summary.expired === 0 && summary.soon === 0) {
    return { text: "None in next 30 days", muted: true };
  }
  return {
    text: `${summary.expired} expired · ${summary.soon} in 30 days`,
    muted: false,
  };
}

function AssetRegistryCard({ data, departmentNames, loading }: Props & { departmentNames: Map<string, string> }) {
  const { items, segments } = useMemo(() => buildAssetModel(data.assets, departmentNames), [data.assets, departmentNames]);
  const { group, index, trigger, popup } = useBreakdown(items, data.assets.length, true);
  // Only active and inactive partition the ring. High risk and verified overlap both.
  const hover = usePieHover(items.flatMap(i => i.color ? [{ label: i.label, color: i.color, value: i.count }] : []), "asset");

  return (
    <section aria-label="Asset registry" className="overview-card h-full lg:col-span-5">
      <Heading title="Asset registry" to="/assets" link="View assets" />
      {loading ? <p role="status">Loading assets...</p> : (
        <div ref={group} className="relative mt-5 flex flex-1 flex-col items-center justify-center gap-5 @min-[390px]:flex-row @min-[480px]:gap-10">
          <div className="relative size-44 shrink-0">
            <svg viewBox="0 0 180 180" className="size-full -rotate-90" aria-hidden="true">
              {!segments.length && <circle cx="90" cy="90" r="73" fill="none" stroke="#F5F5F4" strokeWidth="19" />}
              {segments.map(s => {
                const gap = segments.length === 1 ? 0 : Math.min(0.64, s.size / 4);
                const length = s.size - gap;
                const fraction = index === null ? 1 : s.fractions[index];
                const arc = {
                  cx: 90, cy: 90, r: 73, pathLength: 100, fill: "none",
                  stroke: items[s.status].color, strokeDashoffset: -s.start - gap / 2,
                };
                return (
                  <g key={s.key} style={hover.style(s.status)}
                    onMouseEnter={e => hover.events.onMouseEnter(s, s.status, e)}
                    onMouseMove={e => hover.events.onMouseMove(s, s.status, e)}
                    onClick={e => hover.events.onClick(s, s.status, e)} onMouseLeave={hover.events.onMouseLeave}>
                    <circle {...arc} strokeWidth="19" strokeDasharray={length + " 100"} opacity=".18" />
                    <circle {...arc} strokeWidth={index !== null && fraction ? 23 : 19}
                      strokeDasharray={length * fraction + " 100"}
                      className="transition-[stroke-width,stroke-dasharray] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" />
                  </g>
                );
              })}
            </svg>
            {hover.tooltip}
            {items.map((item, i) => (
              <div key={item.label} aria-hidden="true"
                className={`pointer-events-none absolute inset-0 grid place-content-center text-center transition duration-200 ${(index ?? 0) === i ? "opacity-100" : "translate-y-1 opacity-0"}`}>
                <strong className="text-3xl font-semibold tracking-tight">{percent(item.count, data.assets.length)}%</strong>
                <span className="text-xs text-stone-500">{item.label}</span>
              </div>
            ))}
          </div>
          <div className="w-full max-w-sm">
            {items.map((item, i) => (
              <div key={item.label} className={i === 2 ? "mt-1.5 border-t border-stone-200/80 pt-1.5" : ""}>
                <button type="button" {...trigger(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm transition-colors ${index === i ? "bg-stone-50 text-[#115E59]" : "text-stone-600"}`}>
                  {item.color && <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: item.color }} />}
                  <span className="whitespace-nowrap">{item.label}</span>
                  <strong className="ml-auto font-semibold text-stone-900">{item.count}</strong>
                </button>
              </div>
            ))}
          </div>
          {popup}
        </div>
      )}
    </section>
  );
}

function AssetBreakdownCard({ model, loading }: { model: AssetHealthModel; loading: boolean }) {
  return (
    <section aria-label="Asset breakdown" className="overview-card h-full lg:col-span-7">
      <h2 className="font-serif text-xl font-semibold tracking-tight">Asset breakdown</h2>
      {loading ? <p role="status">Loading assets...</p> : (
        <div className="mt-2 flex flex-1 flex-col">
          {model.breakdown ? (
            <div className="pb-3">
              <h3 className={microLabel}>{model.breakdown.title}</h3>
              <ul className="mt-2 divide-y divide-stone-200/80">
                {model.breakdown.rows.map((row) => (
                  <li key={row.key} className="py-1.5 first:pt-0 last:pb-0">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(150px,1.15fr)_minmax(96px,1.35fr)_auto]">
                      <span
                        className={`min-w-0 truncate text-[13px] ${row.muted ? "text-[#666A6E]" : "text-[#2C2E30]"}`}
                        title={row.label}
                      >
                        {row.label}
                      </span>
                      <span className="text-right text-[13px] whitespace-nowrap text-[#666A6E] tabular-nums sm:order-3">
                        {row.active} of {row.total} active
                      </span>
                      <div
                        aria-hidden="true"
                        className="col-span-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200/70 sm:order-2 sm:col-span-1"
                      >
                        <div
                          className="h-full rounded-full bg-[#0F6258]"
                          style={{ width: `${row.percent}%` }}
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className={model.breakdown ? "border-t border-stone-200/80 pt-3" : "flex flex-1 flex-col justify-center py-2"}>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-0">
              <div className="sm:pr-6">
                <h3 className={microLabel}>Operational status</h3>
                <dl className="mt-1.5 divide-y divide-stone-200/80">
                  {model.statuses.map((row) => (
                    <div key={row.key} className="flex items-baseline justify-between gap-4 py-1 first:pt-0 last:pb-0">
                      <dt className="text-[13px] text-[#2C2E30]">{row.label}</dt>
                      <dd className={`text-[13px] font-medium tabular-nums ${statusCountClass(row.tone, row.count)}`}>
                        {row.count}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="border-t border-stone-200/80 pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
                <h3 className={microLabel}>Risk tier</h3>
                <dl className="mt-1.5 divide-y divide-stone-200/80">
                  {model.risks.map((row) => (
                    <div key={row.key} className="flex items-baseline justify-between gap-4 py-1 first:pt-0 last:pb-0">
                      <dt className="text-[13px] text-[#2C2E30]">{row.label}</dt>
                      <dd className={`text-[13px] font-medium tabular-nums ${row.count > 0 ? "text-[#141517]" : "text-[#8A8D90]"}`}>
                        {row.count}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function AssetReadinessStrip({ model, loading }: { model: AssetHealthModel; loading: boolean }) {
  if (loading) {
    return (
      <section
        aria-label="Asset verification and contract dates"
        className="overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
      >
        <p role="status" className="px-5 py-4 text-sm text-stone-600">Loading asset readiness...</p>
      </section>
    );
  }

  const warranty = expiryHint(model.warranty);
  const amc = expiryHint(model.amc);
  const insurance = expiryHint(model.insurance);
  const metrics: Array<{
    key: string;
    label: string;
    value: number;
    hint: string;
    mutedHint: boolean;
    to?: string;
  }> = [
    {
      key: "verification",
      label: "Pending verification",
      value: model.pendingVerification,
      hint: model.total ? `${model.verified} of ${model.total} verified` : "No assets in scope",
      mutedHint: model.pendingVerification === 0 || model.total === 0,
      to: "/assets",
    },
    {
      key: "warranty",
      label: "Warranty expiring",
      value: model.warranty.expired + model.warranty.soon,
      hint: warranty.text,
      mutedHint: warranty.muted,
    },
    {
      key: "amc",
      label: "AMC / CMC expiring",
      value: model.amc.expired + model.amc.soon,
      hint: amc.text,
      mutedHint: amc.muted,
    },
    {
      key: "insurance",
      label: "Insurance expiring",
      value: model.insurance.expired + model.insurance.soon,
      hint: insurance.text,
      mutedHint: insurance.muted,
    },
  ];

  return (
    <section
      aria-label="Asset verification and contract dates"
      className="overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)] tabular-nums"
    >
      <div className="grid grid-cols-1 divide-y divide-stone-200/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {metrics.map((metric) => (
          <div key={metric.key} className="min-w-0 px-5 py-2.5">
            {metric.to ? (
              <Link
                to={metric.to}
                className="block text-[10px] leading-tight font-semibold tracking-[0.08em] text-[#0B6B5F] uppercase underline-offset-4 hover:text-[#085249] hover:underline"
              >
                {metric.label}
              </Link>
            ) : (
              <span className="block text-[10px] leading-tight font-semibold tracking-[0.08em] text-[#666A6E] uppercase">
                {metric.label}
              </span>
            )}
            <span className="mt-1 block text-[22px] leading-none font-bold tracking-[-0.02em] text-[#141517] tabular-nums">
              {metric.value}
            </span>
            <span className={`mt-1 block text-[11px] leading-snug ${metric.mutedHint ? "text-[#8A8D90]" : "text-[#666A6E]"}`}>
              {metric.hint}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AssetsWidget({ data, departmentNames, loading }: Props & { departmentNames: Map<string, string> }) {
  const model = useMemo(
    () => buildAssetHealthModel(data.assets, departmentNames),
    [data.assets, departmentNames],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        <AssetRegistryCard data={data} departmentNames={departmentNames} loading={loading} />
        <AssetBreakdownCard model={model} loading={loading} />
      </div>
      <AssetReadinessStrip model={model} loading={loading} />
    </div>
  );
}

export function MaintenanceWidget({ data, showCalibration, loading }: Props & { showCalibration: boolean }) {
  const { items, escalated } = useMemo(() => buildPmModel(data), [data]);
  const cal = buildCalibrationModel(data.calibrations);
  const { group, index, trigger, popup } = useBreakdown(items, data.pmSchedules.length);

  return (
    <section className="overview-card">
      <Heading title="Preventive maintenance" to="/pm" link="View schedule" />
      {loading ? <p role="status">Loading schedules...</p> : <>
        <div ref={group} className="relative my-auto py-6">
          <div className="grid grid-cols-2 gap-3 @min-[405px]:grid-cols-4">
            {items.map((item, i) => (
              <button type="button" key={item.label} {...trigger(i)} className="text-left">
                <strong className="text-3xl font-semibold tracking-tight" style={{ color: item.count ? item.ink : undefined }}>
                  {item.count}
                </strong>
                <span className={`mt-1 flex items-center gap-1.5 text-xs text-stone-600 transition-transform duration-200 ${index === i ? "-translate-y-0.5" : ""}`}>
                  <span className="size-2 shrink-0 rounded-[2px]" style={{ background: item.color }} />
                  {item.label}
                </span>
              </button>
            ))}
          </div>
          <div className={`mt-5 flex h-3.5 gap-0.5 overflow-hidden rounded-md ${data.pmSchedules.length ? "bg-white" : "bg-stone-100"}`}>
            {items.map((item, i) => item.count > 0 && (
              <div key={item.label} {...trigger(i)} aria-hidden="true"
                className="transition-opacity duration-200"
                style={{ flex: item.count, background: item.color, opacity: index === null || index === i ? 1 : 0.22 }} />
            ))}
            {escalated > 0 && <div className="bg-stone-100" style={{ flex: escalated }} />}
          </div>
          {escalated > 0 && <p className="mt-2 text-xs text-stone-500">{escalated} escalated to breakdown</p>}
          {popup}
        </div>
        {showCalibration && (
          <div className="border-t border-stone-200/80 pt-2">
            <Link to="/calibration" className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-stone-50/80">
              <Gauge className="size-5 shrink-0 text-[#115E59]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold">Calibration</p>
                <p className="mt-1 text-xs text-stone-500">
                  {cal.overdue > 0 && <span className="text-[#B91C1C]">{cal.overdue} overdue &middot; </span>}
                  {cal.dueSoon} due within 30 days &middot; {cal.scheduled} scheduled later
                </p>
              </div>
              <ChevronRight className="ml-auto size-4 shrink-0 text-stone-500 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </>}
    </section>
  );
}
