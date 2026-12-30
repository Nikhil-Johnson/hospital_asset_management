import { useEffect, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { formatCount } from "@/lib/display";

type Slice = { label: string; value: number; color: string };
type Point = { index: number; x: number; y: number };

function ChartTooltip({ point, slice, total, unit, active }: {
  point: Point; slice?: Slice; total: number; unit: string; active: boolean;
}) {
  return createPortal(
    <div role="tooltip" aria-hidden={!active}
      className="pointer-events-none fixed z-40 w-52 rounded-xl border border-stone-200/80 bg-[#FAFAF8]/82 px-3 py-2 text-xs text-stone-800 tabular-nums shadow-[0_2px_4px_#14151708,0_12px_32px_#1415171a] ring-1 ring-white/70 backdrop-blur-xl backdrop-saturate-150 transition-opacity duration-150"
      style={{ opacity: active ? 1 : 0, left: Math.max(6, Math.min(point.x + 14, innerWidth - 216)),
        top: Math.max(6, point.y > innerHeight - 92 ? point.y - 78 : point.y + 14) }}>
      {slice && total > 0 && <>
        <div className="flex items-center gap-2 font-medium">
          <span className="size-2 shrink-0 rounded-full" style={{ background: slice.color }} />
          <span className="truncate">{slice.label}</span>
        </div>
        <div className="mt-1 flex flex-wrap justify-between gap-x-2">
          <strong>{unit === "INR" ? "₹" + slice.value.toLocaleString("en-IN") : formatCount(slice.value, unit)}</strong>
          <span>{Number((100 * slice.value / total).toFixed(1))}%</span>
        </div>
      </>}
    </div>, document.body,
  );
}

export function usePieHover(slices: Slice[], unit: string) {
  const [point, setPoint] = useState<Point>({ index: -1, x: 0, y: 0 });
  const [visible, setVisible] = useState(false);
  const hide = () => setVisible(false);
  const index = visible ? point.index : -1;
  function show(_: unknown, i: number, event: MouseEvent) {
    if (!slices[i]) return;
    setPoint({ index: i, x: event.clientX, y: event.clientY });
    setVisible(true);
  }
  useEffect(() => {
    if (!visible) return;
    window.addEventListener("scroll", hide, true);
    window.addEventListener("pointerdown", hide);
    window.addEventListener("keydown", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("pointerdown", hide);
      window.removeEventListener("keydown", hide);
    };
  }, [visible]);
  return {
    events: { onMouseEnter: show, onMouseMove: show, onClick: show, onMouseLeave: hide },
    style: (i: number) => ({ opacity: index < 0 || index === i ? 1 : 0.45, transition: "opacity 150ms" }),
    tooltip: typeof document !== "undefined" && <ChartTooltip point={point} active={visible} slice={slices[point.index]}
      total={slices.reduce((sum, s) => sum + s.value, 0)} unit={unit} />,
  };
}
