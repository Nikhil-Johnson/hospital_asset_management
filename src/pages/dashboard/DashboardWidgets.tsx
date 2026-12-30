import { usePieHover } from "@/components/ui/ChartTooltip";
import { Link } from "react-router-dom";
import { Fragment, useRef, type ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Pie, PieChart, Cell } from "recharts";
import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import type { MiniStat } from "@/pages/dashboard/dashboardModel";
import {
  buildProcurementModel,
  buildSpareModel,
  buildTicketModel,
  buildTransferModel,
} from "@/pages/dashboard/dashboardModel";
import { formatCurrency } from "@/lib/format";

function LoadingBlock({ height = 200 }: { height?: number }) {
  return (
    <div className="space-y-3">
      <div className="motion-safe:animate-pulse bg-stone-200/50 motion-reduce:animate-none" style={{ height }} />
      <div className="flex gap-6">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-3 w-16 motion-safe:animate-pulse bg-stone-200/50 motion-reduce:animate-none" />
        ))}
      </div>
    </div>
  );
}

export { UtilizationWidget } from "./UtilizationWidget";
export { AssetsWidget, MaintenanceWidget } from "./EquipmentWidgets";

/* Service calls and procurement share three desktop grid rows. */

const microLabel = "mb-3 text-[11px] font-medium uppercase tracking-[0.09em] text-[#666A6E]";
const countStyle = "font-semibold tabular-nums text-[#141517]";
const priorityColors = ["#A32F2B", "#B8610B", "#7B7D80"];
const workflowColors = {
  OPEN: "#0B6B5F",
  EXTERNAL_SERVICE: "#7B7D80",
  ASSIGNED: "#B8610B",
  IN_PROGRESS: "#47A188",
};
const pipelineColors: Record<string, string> = {
  PENDING_HOD: "#B8610B",
  PENDING_PRINCIPAL: "#E6C27A",
  APPROVED_FOR_PURCHASE: "#47A188",
  PO_UPLOADED: "#0B6B5F",
  FULFILLED: "#0B6B5F",
  REJECTED: "#A32F2B",
};

function BandHalf({ title, link, to, stats, children }: {
  title: string;
  link: string;
  to: string;
  stats: MiniStat[];
  children: ReactNode;
}) {
  return (
    <section className="overview-card h-full text-[13px] text-[#2C2E30]">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141517] lg:text-[26px]">
          {title}
        </h2>
        <Link to={to} className="font-medium whitespace-nowrap text-[#0B6B5F] underline-offset-4 hover:text-[#085249] hover:underline">
          {link}
        </Link>
      </header>
      <dl className={`grid gap-x-3 gap-y-3 border-b border-[#E6E5E0] pb-4 ${
        stats.some(stat => stat.value.length > 8)
          ? "@min-[340px]:grid-cols-2 @min-[540px]:grid-cols-[1fr_1fr_1fr_2fr]"
          : "grid-cols-2 @min-[540px]:grid-cols-4"
      }`}>
        {stats.map(stat => (
          <div key={stat.label} className="@container flex min-w-0 flex-col items-center text-center">
            <dt className="mt-1.5 text-[12.5px] leading-snug font-normal text-[#5F6368]">{stat.label}</dt>
            <dd style={{ fontSize: `clamp(0.875rem, ${150 / Math.max(1, stat.value.length)}cqi, 1.75rem)` }}
              className={`order-first w-full min-w-0 leading-9 font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums ${
              stat.label === "Critical" ? "text-[#A32F2B]"
                : stat.label === "Unassigned" || stat.label === "Awaiting review" ? "text-[#B8610B]"
                : "text-[#141517]"
            }`}>{stat.value}</dd>
          </div>
        ))}
      </dl>
      <div className="min-w-0 pt-4">{children}</div>
    </section>
  );
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

function Track({ percent, color, minimum = false }: { percent: number; color: string; minimum?: boolean }) {
  return (
    <div aria-hidden="true" className="h-[6px] w-full overflow-hidden rounded-full bg-[#E9EAEB]">
      <div className="h-full rounded-full" style={{ width: `${percent}%`, minWidth: minimum ? 6 : 0, backgroundColor: color }} />
    </div>
  );
}

function PriorityRing({ model }: { model: ReturnType<typeof buildTicketModel> }) {
  const slices = model.priority.map((item, i) => ({ ...item, fill: priorityColors[i] }));
  const calls = slices.filter(s => s.count > 0);
  const hover = usePieHover(calls.map(s => ({ label: s.label, value: s.count, color: s.fill })), "call");
  return (
    <div>
      <h3 className={microLabel}>By priority</h3>
      <div className="flex flex-wrap items-center gap-3 xl:gap-5">
        <div className="relative size-32 shrink-0">
          <PieChart width={128} height={128} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <Pie {...hover.events}
              data={model.openTotal ? calls : [{ count: 1, fill: "#E9EAEB" }]}
              nameKey="label" dataKey="count" innerRadius={44} outerRadius={60}
              startAngle={90} endAngle={-270} paddingAngle={2}
              stroke="#FFFFFF" strokeWidth={2} isAnimationActive={false}
            >
              {calls.map((s, i) => <Cell key={s.label} fill={s.fill} style={hover.style(i)} />)}
            </Pie>
          </PieChart>
          {hover.tooltip}
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <strong style={{ fontSize: Math.min(24, 114 / String(model.openTotal).length) }} className="leading-none font-bold text-[#141517] tabular-nums">{model.openTotal}</strong>
            <span className="mt-1 text-[11px] text-[#666A6E]">{model.openTotal === 1 ? "Open call" : "Open calls"}</span>
          </div>
        </div>
        <ul className="min-w-24 space-y-3.5">
          {slices.map(slice => (
            <li key={slice.label} className="flex items-center gap-2">
              <Dot color={slice.fill} />{slice.label}
              <span className={`ml-auto ${countStyle}`}>{slice.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function TicketsWidget({ data, loading }: { data: DashboardOverviewData; loading: boolean }) {
  const model = buildTicketModel(data.tickets);

  return (
    <BandHalf title="Breakdown service calls" link="View calls" to="/tickets" stats={model.stats}>
      {loading ? <LoadingBlock height={190} /> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(236px,1.08fr)_minmax(0,1fr)] xl:gap-x-6">
          <PriorityRing model={model} />
          <div>
            <h3 className={microLabel}>Workflow status</h3>
            <ul className="space-y-4">
              {Object.entries(workflowColors).map(([key, color]) => {
                const item = model.statuses.find(status => status.key === key)!;
                const percent = model.openTotal ? Math.round(item.count / model.openTotal * 100) : 0;
                return (
                  <li key={key}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      {item.label}
                      <span className="flex gap-2 tabular-nums">
                        <span className={countStyle}>{item.count}</span>
                        <span className="text-[#666A6E]">{percent}%</span>
                      </span>
                    </div>
                    <Track percent={percent} color={color} />
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </BandHalf>
  );
}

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
  const total = model.items.reduce((sum, item) => sum + item.count, 0);

  return (
    <BandHalf title="Indents and procurement" link="View indents" to="/procurement" stats={stats}>
      {loading ? <LoadingBlock height={170} /> : (
        <>
          <h3 className={microLabel}>Indent pipeline</h3>
          <ul className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2.5 sm:grid-cols-[minmax(155px,195px)_minmax(0,1fr)_auto] sm:gap-x-4">
            {model.items.map(item => {
              const percent = total ? Math.round(item.count / total * 100) : 0;
              const color = pipelineColors[item.key];
              return (
                <li key={item.key} className="col-span-3 grid grid-cols-subgrid items-center">
                  <span className="flex items-center gap-2.5">
                    <Dot color={item.key === "FULFILLED" ? "#DCDCD8" : color} />{item.label}
                  </span>
                  <Track percent={percent} color={color} minimum={item.count > 0} />
                  <span className="grid grid-cols-[minmax(20px,auto)_38px] items-baseline gap-x-2 text-right tabular-nums">
                    <span className={countStyle}>{item.count}</span>
                    <span className="text-[#666A6E]">{percent}%</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </BandHalf>
  );
}

/* Spares and transfers */

const sectionTitle = "text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141517] lg:text-[26px]";
const columnTitle = "text-[11px] font-medium uppercase tracking-[0.07em] text-[#666A6E]";
const stageLink = "group -ml-2.5 sm:-mr-2.5 rounded-md px-2.5 py-2 hover:bg-[#F5F5F1] motion-safe:transition-colors duration-150";

function ViewLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="group inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-[#0B6B5F] hover:text-[#085249] motion-safe:transition-colors duration-150">
      {children}
      <ArrowRight aria-hidden className="size-3.5 motion-safe:transition-transform duration-150 ease-out motion-safe:group-hover:translate-x-[3px]" />
    </Link>
  );
}

type StockModel = ReturnType<typeof buildSpareModel>;

function StockSummary({ model }: { model: StockModel }) {
  const metrics = [
    { value: model.skus, label: model.skus === 1 ? "SKU" : "SKUs", color: "#0B6B5F" },
    { value: model.units, label: model.units === 1 ? "unit on hand" : "units on hand", color: "#141517" },
    { value: model.low, label: "low stock", color: "#B8610B" },
    { value: model.out, label: "out of stock", color: "#A32F2B" },
  ];
  return (
    <ul className="order-last flex w-full flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[13px] text-[#5F6368] lg:order-none lg:ml-auto lg:w-auto">
      {metrics.map(({ value, label, color }, i) => (
        <li key={label} className="whitespace-nowrap">
          {i > 0 && <span aria-hidden className="mr-2.5 text-[#C5C7C9]">&middot;</span>}
          <strong className="font-semibold" style={{ color }}>{value}</strong> {label}
        </li>
      ))}
    </ul>
  );
}

const stockGrid = "grid grid-cols-[minmax(0,1fr)_auto_auto_16px] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_72px_92px_124px_24px] lg:grid-cols-[minmax(190px,1.25fr)_minmax(220px,2.2fr)_72px_92px_124px_24px] lg:gap-x-6";

function StockRow({ item, scaleMax }: { item: StockModel["items"][number]; scaleMax: number }) {
  const tooltip = useRef<HTMLSpanElement>(null);
  function positionTooltip() {
    const tip = tooltip.current;
    if (!tip?.parentElement) return;
    const track = tip.parentElement.getBoundingClientRect();
    // Leave room for the sticky header when a row is near the viewport top.
    tip.toggleAttribute("data-below", track.top < tip.offsetHeight + 68);
  }

  const { name, stock, reorder, low } = item;
  const color = stock === 0 ? "#A32F2B" : low ? "#D48224" : "#0B6B5F";
  const status = stock === 0 ? "Out of stock" : low ? "Low stock" : "In stock";
  const delta = stock - reorder;
  const deltaColor = delta < 0 ? "#A32F2B" : delta <= 1 ? "#B8610B" : "#0B6B5F";

  return (
    <Link to="/spares" onFocus={positionTooltip} className={`group ${stockGrid} min-h-[50px] border-b border-[#EAE9E4] py-2 text-[13px] text-[#2C2E30] hover:bg-[#F5F5F1] motion-safe:transition-colors duration-150`}>
      <span className="wrap-anywhere">{name}</span>
      <span onMouseEnter={positionTooltip} className="group/track relative hidden h-2 rounded-full bg-[#ECECE8] lg:block" aria-hidden>
        <span className="block h-full rounded-full motion-safe:transition-[width,background-color] duration-200"
          style={{ width: `${100 * stock / scaleMax}%`, backgroundColor: color }} />
        <span className="pointer-events-none absolute -top-1 h-4 w-[1.5px] -translate-x-1/2 bg-[#2C2E30]/75 group-hover:bg-[#141517] motion-safe:transition-colors duration-150"
          style={{ left: `${100 * reorder / scaleMax}%` }} />
        <span ref={tooltip} className="pointer-events-none absolute bottom-full data-below:bottom-auto data-below:top-full data-below:mt-3 left-1/2 z-10 mb-3 hidden w-max max-w-72 -translate-x-1/2 rounded-md border border-[#E6E5E0] bg-white px-3 py-2 text-xs shadow-sm group-hover/track:block group-focus-visible:block">
          <strong className="block font-semibold wrap-anywhere">{name}</strong>
          <span className="my-0.5 block">{stock} on hand &middot; Reorder at {reorder}</span>
          <span style={{ color: deltaColor }}>
            {delta === 0 ? "At reorder point" : `${Math.abs(delta)} ${delta < 0 ? "below" : "above"} reorder point`}
          </span>
        </span>
      </span>
      <span className={`text-right font-semibold max-sm:w-14 ${stock === 0 ? "text-[#A32F2B]" : "text-[#141517]"}`}>
        {stock}<span className="sr-only"> on hand</span>
      </span>
      <span className="text-right max-sm:w-16"><span className="sr-only">Reorder at </span>{reorder}</span>
      <span className="flex items-center gap-2 max-sm:col-span-3 max-sm:row-start-2 max-sm:mt-1 sm:pl-3">
        <Dot color={color} />{status}
      </span>
      <ArrowRight aria-hidden className="size-4 justify-self-end text-[#A0A3A7] group-hover:text-[#0B6B5F] motion-safe:transition-[translate,color] duration-150 motion-safe:group-hover:translate-x-[3px] max-sm:col-start-4 max-sm:row-start-1" />
    </Link>
  );
}

export function SparesWidget({ data, loading }: { data: DashboardOverviewData; loading: boolean }) {
  const model = buildSpareModel(data.spares);
  return (
    <section className="overview-card h-full tabular-nums">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <h2 className={sectionTitle}>Spares stock health</h2>
        {!loading && <StockSummary model={model} />}
        <ViewLink to="/spares">View inventory</ViewLink>
      </header>
      {loading ? <LoadingBlock height={120} /> : !model.items.length ? (
        <p className="text-sm text-[#666A6E]">No spare parts registered yet</p>
      ) : (
        <>
          <div className={`${stockGrid} ${columnTitle} border-b border-[#E6E5E0] pb-2.5`}>
            <span>Spare part</span>
            <span className="hidden items-center gap-3 lg:flex">
              Stock level <span aria-hidden className="h-3 w-[1.5px] bg-[#2C2E30]/75" />
              <span className="tracking-normal normal-case">Reorder point</span>
            </span>
            <span className="text-right max-sm:w-14">On hand</span>
            <span className="text-right max-sm:w-16">Reorder at</span>
            <span className="hidden pl-3 sm:block">Status</span>
          </div>
          {model.items.map(item => <StockRow key={item.id} item={item} scaleMax={model.scaleMax} />)}
        </>
      )}
    </section>
  );
}

const transferHints = {
  PENDING_HANDOVER: "Awaiting handover from outgoing ward",
  PENDING_RECEIPT: "In transit, awaiting receipt confirmation",
  COMPLETED: "Transfer completed and custodian updated",
  CANCELLED: "Cancelled transfer requests",
};

export function TransfersWidget({ data, loading }: { data: DashboardOverviewData; loading: boolean }) {
  const { stages, pending, condemned, disposed } = buildTransferModel(data.transfers, data.decommissions);
  return (
    <section className="overview-card h-full tabular-nums">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className={sectionTitle}>Transfers and condemnation</h2>
        <ViewLink to="/transfers">View transfers</ViewLink>
      </header>
      {loading ? <LoadingBlock height={96} /> : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="lg:pr-7">
            <h3 className={`${columnTitle} mb-4`}>Asset transfers</h3>
            <div className="grid grid-cols-2 gap-y-2 sm:flex sm:items-center sm:gap-x-5 xl:gap-x-8 sm:[&>a:last-child]:ml-4">
              {stages.map(({ key, count, label }) => {
                const queued = key === "PENDING_HANDOVER" || key === "PENDING_RECEIPT";
                const color = !count ? "#2C2E30" : queued ? "#B8610B" : key === "COMPLETED" ? "#0B6B5F" : "#141517";
                return (
                  <Fragment key={key}>
                    <Link to="/transfers" title={transferHints[key]} className={`${stageLink} flex flex-col items-center text-center`}>
                      <span className="text-[26px] leading-none font-semibold" style={{ color }}>{count}</span>
                      <span className="mt-2 text-[13px] text-[#5F6368] group-hover:text-[#141517] motion-safe:transition-colors duration-150 sm:whitespace-nowrap">{label}</span>
                    </Link>
                    {queued && <ArrowRight aria-hidden className="hidden size-3.5 text-[#A6A9AD] sm:block" />}
                  </Fragment>
                );
              })}
            </div>
          </div>
          <div className="mt-4 border-t border-[#E6E5E0] pt-4 lg:mt-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
            <h3 className={`${columnTitle} mb-4`}>Condemnation and disposal</h3>
            <Link to="/transfers" className={`${stageLink} flex items-center gap-2`}>
              {!pending && <Check aria-hidden strokeWidth={2.2} className="size-4 shrink-0 self-start mt-1 text-[#0B6B5F]" />}
              <span>
                <span className="flex items-baseline gap-2 text-[15px] font-semibold text-[#141517]">
                  {pending ? <><span className="text-[26px] leading-none text-[#B8610B]">{pending}</span> awaiting approval</> : "No assets awaiting approval"}
                </span>
                <span className="mt-2 block text-[12.5px] text-[#666A6E]">{condemned} condemned &middot; {disposed} disposed</span>
              </span>
              <ArrowRight aria-hidden className="ml-auto size-4 shrink-0 text-[#0B6B5F] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:transition-[translate,opacity] duration-150 motion-safe:group-hover:translate-x-[2px]" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
