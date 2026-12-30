import { formatCount } from "@/lib/display";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis, type BarShapeProps } from "recharts";
import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import { buildUtilizationModel, metrics, parseLocalDateKey, toLocalDateKey, type Metric, type Period } from "./dashboardModel";

const periods = [7, 14, "all"] as const;
const keys = Object.keys(metrics) as Metric[];
const periodName = (period: Period) => period === "all" ? "All recent logs" : `Last ${formatCount(period, "day")}`;
const dateLabel = (key: string, full = false) =>
  parseLocalDateKey(key).toLocaleDateString("en-GB", full
    ? { day: "numeric", month: "long", year: "numeric" }
    : { day: "numeric", month: "short" });

function useLocalToday() {
  const [today, setToday] = useState(() => toLocalDateKey(new Date()));
  useEffect(() => {
    let timer: number;
    function update() {
      const now = new Date();
      setToday(toLocalDateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(update, midnight.getTime() - now.getTime());
    }
    update();
    return () => window.clearTimeout(timer);
  }, []);
  return today;
}

function PeriodPicker({ period, select, range }: {
  period: Period; select: (value: Period) => void; range: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative ml-auto" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg border border-stone-200/80 px-3 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50">
        <Calendar className="size-3.5" aria-hidden="true" />
        {periodName(period)}
        <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div id={id} inert={!open}
        className={`overview-glass absolute right-0 top-full z-20 mt-2 w-56 p-1.5 text-xs transition duration-200 ${open ? "opacity-100" : "pointer-events-none -translate-y-1 opacity-0"}`}>
        {periods.map(value => (
          <button key={value} type="button" aria-pressed={period === value}
            onClick={() => { select(value); setOpen(false); button.current?.focus(); }}
            className="block w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-stone-900/5 aria-pressed:font-semibold aria-pressed:text-[#115E59]">
            {periodName(value)}
          </button>
        ))}
        {range && <p className="mt-1 whitespace-nowrap border-t border-stone-200 px-3 py-2 text-[11px] text-stone-500">{range}</p>}
      </div>
    </div>
  );
}

type Model = ReturnType<typeof buildUtilizationModel>;

function MetricStrip({ model, metric, select }: { model: Model; metric: Metric; select: (value: Metric) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const node = strip.current!;
    const current = node.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!;
    const observer = new ResizeObserver(measure);
    function measure() {
      setLine({ left: current.offsetLeft, width: current.offsetWidth });
    }
    measure();
    observer.observe(node);
    observer.observe(current);
    return () => observer.disconnect();
  }, [metric]);

  return (
    <div ref={strip} role="group" aria-label="Utilization metric"
      className="relative mt-3 grid grid-cols-[1fr_1fr_0.8fr_auto] gap-1 border-b border-stone-200/80 sm:flex sm:gap-10">
      {keys.map(key => (
        <button key={key} type="button" aria-pressed={key === metric} onClick={() => select(key)}
          className="flex min-w-0 flex-col justify-between gap-1 pb-3 text-left text-stone-500 transition-colors hover:text-stone-900 aria-pressed:text-[#115E59]">
          <span className="text-[11px] font-medium wrap-anywhere sm:text-xs">{metrics[key]}</span>
          <strong className="text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl">
            {key === "hours" ? Number(model.totals.hours.toFixed(2)) : model.totals[key]}
          </strong>
        </button>
      ))}
      <div className="flex flex-col justify-between gap-1 pb-3 text-stone-500">
        <span className="text-[11px] font-medium sm:text-xs">Departments</span>
        <span className="text-xl font-medium tracking-tight sm:text-2xl">{model.departments.length}</span>
      </div>
      <span aria-hidden="true" style={{ width: line.width, transform: `translateX(${line.left}px)` }}
        className="absolute -bottom-px left-0 h-0.5 rounded-full bg-[#115E59] transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" />
    </div>
  );
}

function DayDetails({ model, date, metric }: { model: Model; date: string; metric: Metric }) {
  const day = model.daily.find(d => d.date === date);
  if (!day) return null;
  const sorted = model.departments.map((d, i) => ({ ...d, value: day.values[i] })).sort((a, b) => b.value - a.value);
  const format = (value: number) => value.toLocaleString("en-GB", { maximumFractionDigits: 2 });
  return (
    <div className="overview-glass w-[min(17rem,65vw)] p-3 text-xs">
      <p className="font-semibold">{dateLabel(day.date, true)}</p>
      <p className="mt-1 flex justify-between border-b border-stone-200 pb-2 text-stone-600">
        {metrics[metric]}<strong>{format(day.total)}</strong>
      </p>
      {sorted.map(d => (
        <div key={d.id} className="mt-2 flex items-center gap-2">
          <span className="size-2 shrink-0 rounded-full" style={{ background: d.color }} />
          <span className="mr-auto min-w-0 wrap-anywhere whitespace-normal">{d.name}</span>
          <strong>{format(d.value)}</strong>
          <span className="w-10 shrink-0 text-right text-stone-500">{day.total ? Math.round(100 * d.value / day.total) : 0}%</span>
        </div>
      ))}
    </div>
  );
}

export function UtilizationWidget({
  data,
  loading,
  period: controlledPeriod,
  metric: controlledMetric,
  onPeriodChange,
  onMetricChange,
}: {
  data: DashboardOverviewData;
  loading: boolean;
  period?: Period;
  metric?: Metric;
  onPeriodChange?: (period: Period) => void;
  onMetricChange?: (metric: Metric) => void;
}) {
  const [localPeriod, setLocalPeriod] = useState<Period>(7);
  const [localMetric, setLocalMetric] = useState<Metric>("hours");
  const period = controlledPeriod ?? localPeriod;
  const metric = controlledMetric ?? localMetric;
  const selectPeriod = (value: Period) => {
    setLocalPeriod(value);
    onPeriodChange?.(value);
  };
  const selectMetric = (value: Metric) => {
    setLocalMetric(value);
    onMetricChange?.(value);
  };
  const [highlight, setHighlight] = useState<string | null>(null);
  const today = useLocalToday();
  const [narrow, setNarrow] = useState(false);
  const model = useMemo(() => buildUtilizationModel(data, period, metric, today), [data, period, metric, today]);
  const { daily, departments } = model;
  const first = daily[0]?.date;
  const last = daily.at(-1)?.date;
  const end = last ? dateLabel(last) + " " + last.slice(0, 4) : "";
  const startYear = first?.slice(0, 4) === last?.slice(0, 4) ? "" : " " + first?.slice(0, 4);
  const range = first && first !== last ? dateLabel(first) + startYear + " to " + end : end;

  return (
    <section className="overview-card h-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">Daily utilization</h2>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          <PeriodPicker period={period} select={selectPeriod} range={range} />
        </div>
      </div>
      {loading ? <p role="status">Loading utilization...</p> : <>
        <MetricStrip model={model} metric={metric} select={selectMetric} />
        {model.totals[metric] === 0 ? (
          <div className="py-6 text-center text-sm text-stone-500">{model.totals.logs ? "No " + metrics[metric].toLowerCase() + " recorded for this period." : "No shift logs for this period."}</div>
        ) : (
          <div className="mt-4 h-60 min-w-0">
            <ResponsiveContainer width="100%" height="100%" onResize={width => setNarrow(width < 400)}>
              <BarChart data={daily} margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="#E7E5E4" strokeDasharray="3 4" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} minTickGap={10}
                  interval={period === 7 && !narrow ? 0 : period === "all" ? "preserveEnd" : "equidistantPreserveEnd"}
                  tickFormatter={date => date === today ? "Today" : dateLabel(date)}
                  tick={({ x, y, payload }) => {
                    const current = payload.value === today;
                    return <text x={x} y={y} dy={13} textAnchor="middle" fontSize={11} fontWeight={current ? 700 : 400}
                      fill={current ? "#115E59" : "#78716C"}>{current ? "Today" : dateLabel(payload.value)}</text>;
                  }} />
                <YAxis width="auto" axisLine={false} tickLine={false} allowDecimals={metric === "hours"}
                  tick={{ fontSize: 11, fill: "#78716C" }} />
                <Tooltip cursor={{ fill: "#115E5909" }} isAnimationActive={false}
                  content={({ active, label }) => active ? <DayDetails model={model} date={String(label)} metric={metric} /> : null} />
                {departments.map((d, i) => (
                  <Bar key={d.id} stackId="department" dataKey={`values[${i}]`} name={d.name}
                    fill={d.color} maxBarSize={60} isAnimationActive={false}
                    shape={({ x, y, width, height, payload }: BarShapeProps) => {
                      if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
                      // Recharts can still be drawing the previous window after daily changes.
                      const day: Model["daily"][number] | undefined = payload;
                      if (!day || !Number.isInteger(day.top) || !(day.values?.[i] > 0)) return null;
                      const top = day.top === i;
                      return (
                        <g className="transition-opacity duration-200" opacity={!highlight || highlight === d.id ? 1 : 0.18}>
                          <Rectangle x={x} y={y} width={width} height={height} fill={d.color}
                            stroke="white" strokeWidth={Math.min(1.5, height / 4)} radius={top ? [5, 5, 0, 0] : 0} />
                        </g>
                      );
                    }} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {departments.map(d => (
              <button key={d.id} type="button" onMouseEnter={() => setHighlight(d.id)} onMouseLeave={() => setHighlight(null)}
                onFocus={() => setHighlight(d.id)} onBlur={() => setHighlight(null)} onKeyDown={e => { if (e.key === "Escape") setHighlight(null); }}
                className="flex items-center gap-1.5 text-stone-600 transition-colors hover:text-stone-950">
                <span className="size-2 rounded-full" style={{ background: d.color }} />{d.name}
              </button>
            ))}
          </div>
          <Link className="overview-link" to="/utilization">View logs</Link>
        </div>
      </>}
    </section>
  );
}
