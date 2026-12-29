import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, RefreshCw } from "lucide-react";

type Phase = "idle" | "loading" | "success" | "error";

export function highlightRefresh(button: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const scope = button.closest("[data-refresh-scope]");
  const selector = "tbody, .overview-card, .kpi-strip, [data-refresh-surface]:not(:has(table)), [aria-label='Key metrics'] button";
  scope?.querySelectorAll(selector).forEach(surface => {
    surface.animate?.([{ backgroundColor: "rgba(15,98,88,0.055)" }, { backgroundColor: getComputedStyle(surface).backgroundColor }], { duration: 900, easing: "ease-out" });
  });
}

export function RefreshButton({
  onRefresh, disabled, iconOnly, label = "Refresh", size = "sm",
}: {
  onRefresh: () => Promise<boolean | void>;
  disabled?: boolean;
  iconOnly?: boolean;
  label?: string;
  size?: "sm" | "md";
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const timer = useRef<number | undefined>(undefined);
  const request = useRef(0);
  const busy = phase === "loading";
  useEffect(() => () => {
    request.current++;
    window.clearTimeout(timer.current);
  }, []);

  async function run(button: HTMLButtonElement) {
    const id = ++request.current;
    window.clearTimeout(timer.current);
    setPhase("loading");
    const start = performance.now();
    let success = false;
    try {
      success = (await onRefresh()) !== false;
    } catch {
      success = false;
    }
    if (id !== request.current) return;
    timer.current = window.setTimeout(() => {
      setPhase(success ? "success" : "error");
      if (success) highlightRefresh(button);
      timer.current = window.setTimeout(() => setPhase("idle"), success ? 1300 : 1500);
    }, Math.max(0, 450 - (performance.now() - start)));
  }

  return (
    <button type="button" aria-label={label} aria-busy={busy} disabled={disabled || busy}
      onClick={event => void run(event.currentTarget)}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white font-medium text-stone-700 transition-colors enabled:hover:border-stone-400 enabled:hover:bg-stone-50 disabled:cursor-wait motion-reduce:transition-none ${
        iconOnly ? "size-9" : size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm"
      }`}>
      <span aria-hidden="true" className="relative size-4">
        <RefreshCw className={`absolute inset-0 size-4 motion-safe:transition-opacity ${busy ? "refresh-turn" : ""} ${busy || phase === "idle" ? "opacity-100" : "opacity-0"}`} />
        <Check className={`absolute inset-0 size-4 text-[#0F6258] motion-safe:transition-opacity ${phase === "success" ? "opacity-100" : "opacity-0"}`} />
        <CircleAlert className={`absolute inset-0 size-4 text-[#B91C1C] motion-safe:transition-opacity ${phase === "error" ? "opacity-100" : "opacity-0"}`} />
      </span>
      {!iconOnly && label}
      <span role="status" className="sr-only">{phase === "error" ? "Refresh failed" : phase === "success" ? "Updated" : busy ? "Refreshing" : ""}</span>
    </button>
  );
}
