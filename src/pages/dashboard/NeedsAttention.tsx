import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import { Modal } from "@/components/ui/Modal";
import { buildAttentionModel, type AttentionItem } from "@/pages/dashboard/dashboardModel";

function AttentionRow({ item }: { item: AttentionItem }) {
  return (
    <Link
      to={item.href}
      className="group grid grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-3 py-4 sm:grid-cols-[minmax(0,1fr)_11.5rem_1rem] sm:gap-x-5"
    >
      <span className="min-w-0">
        <span
          className="block truncate text-[17px] leading-snug font-semibold text-[#141517] motion-safe:transition-colors motion-safe:duration-150 group-hover:text-[#0B6B5F] sm:text-[18px]"
          title={item.title}
        >
          {item.title}
        </span>
        <span className="mt-0.5 block truncate text-[13px] leading-snug text-[#666A6E]" title={item.meta}>
          {item.meta}
        </span>
      </span>
      <span
        className="col-start-1 row-start-2 mt-0.5 self-center text-[14px] leading-snug font-medium sm:col-start-2 sm:row-start-1 sm:mt-0 sm:text-[15px]"
        style={{ color: item.statusColor }}
      >
        {item.status}
      </span>
      <ChevronRight
        aria-hidden="true"
        className="col-start-2 row-span-2 row-start-1 size-4 shrink-0 justify-self-end self-center text-[#8A8D90] motion-safe:transition-[translate,color] motion-safe:duration-150 group-hover:translate-x-0.5 group-hover:text-[#0B6B5F] sm:col-start-3 sm:row-span-1"
      />
    </Link>
  );
}

function AttentionSkeleton() {
  return (
    <div role="status" aria-label="Loading needs attention">
      {[0, 1, 2].map((key) => (
        <div key={key} className="border-b border-[#EFEEE9] py-4 last:border-b-0">
          <div className="h-4 w-44 motion-safe:animate-pulse bg-stone-200/60 motion-reduce:animate-none" />
          <div className="mt-2 h-3 w-56 motion-safe:animate-pulse bg-stone-200/50 motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

/**
 * Live, read-only priorities queue: open breakdown calls plus indents waiting
 * on HOD or Principal approval, already scoped by the dashboard hook. The card
 * shows the three most important items and the full list opens in a dialog.
 */
export function NeedsAttention({
  data,
  departmentNames,
  loading,
}: {
  data: DashboardOverviewData;
  departmentNames: Map<string, string>;
  loading: boolean;
}) {
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const { items, total } = useMemo(
    () => buildAttentionModel(data, departmentNames),
    [data, departmentNames],
  );
  const topRows = items.slice(0, 3);

  return (
    <section aria-labelledby={headingId} className="overview-card h-full lg:p-7">
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id={headingId}
          className="font-serif text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141517] lg:text-[28px]"
        >
          Needs attention
        </h2>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={loading}
          className="group inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-[#0B6B5F] underline-offset-4 motion-safe:transition-colors motion-safe:duration-150 hover:text-[#085249] hover:underline disabled:cursor-default disabled:opacity-60"
        >
          View all{loading ? "" : ` ${total}`}
          <ArrowUpRight
            aria-hidden="true"
            className="size-3.5 motion-safe:transition-transform motion-safe:duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </button>
      </header>

      {loading ? (
        <AttentionSkeleton />
      ) : topRows.length === 0 ? (
        <p className="py-6 text-sm text-[#666A6E]">
          Nothing needs attention in your scope right now.
        </p>
      ) : (
        <div className="divide-y divide-[#EAE9E4]">
          {topRows.map((item) => (
            <AttentionRow key={`${item.kind}-${item.id}`} item={item} />
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Needs attention"
        description={`${total} ${total === 1 ? "item" : "items"} in your scope`}
        size="lg"
      >
        {items.length === 0 ? (
          <p className="py-4 text-sm text-slate-500">
            Nothing needs attention in your scope right now.
          </p>
        ) : (
          <div className="divide-y divide-[#EAE9E4]">
            {items.map((item) => (
              <AttentionRow key={`${item.kind}-${item.id}`} item={item} />
            ))}
          </div>
        )}
      </Modal>
    </section>
  );
}
