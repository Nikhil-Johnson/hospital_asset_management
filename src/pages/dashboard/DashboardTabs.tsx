import { useLayoutEffect, useRef, type KeyboardEvent } from "react";

export type DashboardTabKey =
  | "priorities"
  | "asset-health"
  | "utilization"
  | "service-pm"
  | "procurement"
  | "stock-transfers";

export type DashboardTab = {
  key: DashboardTabKey;
  label: string;
};

export function DashboardTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: DashboardTab[];
  active: DashboardTabKey;
  onChange: (key: DashboardTabKey) => void;
}) {
  const refs = useRef(new Map<DashboardTabKey, HTMLButtonElement>());
  const scroller = useRef<HTMLDivElement>(null);

  // KPI clicks can activate an off-screen tab without moving keyboard focus.
  useLayoutEffect(() => {
    const strip = scroller.current;
    const button = refs.current.get(active);
    if (!strip || !button) return;
    const bounds = strip.getBoundingClientRect();
    const tab = button.getBoundingClientRect();
    if (tab.left < bounds.left) strip.scrollLeft += tab.left - bounds.left;
    else if (tab.right > bounds.right) strip.scrollLeft += tab.right - bounds.right;
  }, [active, tabs[0]?.key]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex];
    if (!next) return;
    onChange(next.key);
    requestAnimationFrame(() => refs.current.get(next.key)?.focus());
  }

  return (
    <div className="border-b border-[#E6E5E0]">
      <div ref={scroller} className="scrollbar-slim -mb-px overflow-x-auto">
        <div
          role="tablist"
          aria-label="Dashboard sections"
          className="flex w-max items-center gap-4 sm:gap-5"
        >
          {tabs.map((tab, index) => {
            const selected = tab.key === active;
            return (
              <button
                key={tab.key}
                ref={(node) => {
                  if (node) refs.current.set(tab.key, node);
                  else refs.current.delete(tab.key);
                }}
                type="button"
                role="tab"
                id={`dashboard-tab-${tab.key}`}
                aria-selected={selected}
                aria-controls="dashboard-tabpanel"
                tabIndex={selected ? 0 : -1}
                onClick={() => onChange(tab.key)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                className={`shrink-0 border-b-2 pt-1 pb-2.5 text-[15px] whitespace-nowrap motion-safe:transition-colors motion-safe:duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#115E59] motion-reduce:transition-none ${
                  selected
                    ? "border-[#0B6B5F] font-semibold text-[#0B6B5F]"
                    : "border-transparent font-normal text-[#2C2E30] hover:text-[#141517]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
