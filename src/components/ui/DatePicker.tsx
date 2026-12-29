import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { todayIso } from "@/lib/format";
import { inputClass } from "./Form";

type Props = {
  id?: string;
  value: string;
  onChange: (date: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  "aria-label"?: string;
};

const monthNames = Array.from({ length: 12 }, (_, i) =>
  new Date(2020, i).toLocaleString("en-US", { month: "long" }),
);
const pad = (n: number) => String(n).padStart(2, "0");
const action = "rounded-md p-1.5 hover:bg-stone-100 disabled:text-stone-300";

export function DatePicker({ id, value, onChange, min, max, disabled, required, ...props }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const validity = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const today = todayIso();
  const [cursor, setCursor] = useState(new Date());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const start = Number(min?.slice(0, 4) || Math.min(1900, year));
  const end = Number(max?.slice(0, 4) || Math.max(2150, year));
  const blocked = (date: string) => Boolean((min && date < min) || (max && date > max));
  const error = !value ? (required ? "Select a date." : "") : blocked(value) ? "Select a date within the allowed range." : "";

  useLayoutEffect(() => { validity.current?.setCustomValidity(error); }, [error]);
  useLayoutEffect(() => {
    const button = trigger.current;
    const pop = panel.current;
    if (!open || !button || !pop) return;
    function position() {
      const rect = button!.getBoundingClientRect();
      const { offsetWidth, offsetHeight } = pop!;
      const below = rect.bottom + 5;
      const top = below + offsetHeight <= innerHeight - 8 ? below : rect.top - offsetHeight - 5;
      pop!.style.left = Math.max(8, Math.min(rect.left, innerWidth - offsetWidth - 8)) + "px";
      pop!.style.top = Math.max(8, Math.min(top, innerHeight - offsetHeight - 8)) + "px";
    }
    function outside(e: Event) {
      if (!pop!.contains(e.target as Node) && !button!.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      button!.focus();
    }
    position();
    pop.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  function select(date: string) {
    onChange(date);
    setTouched(true);
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div className="relative">
      <button {...props} type="button" id={id} ref={trigger} aria-expanded={open} aria-haspopup="dialog"
        disabled={disabled} aria-invalid={touched && !!error}
        className={inputClass + " flex pr-8 items-center gap-2 whitespace-nowrap text-left focus:border-[#0F6258] focus:ring-2 focus:ring-[#0F6258]/15"}
        onClick={() => {
          if (open) { setOpen(false); return; }
          const date = value || today;
          const anchor = min && date < min ? min : max && date > max ? max : date;
          setCursor(new Date(anchor + "T12:00:00"));
          setOpen(true);
        }}>
        <Calendar className="size-4 text-stone-500" />
        {value ? new Date(value + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
          : <span className="text-stone-400">Select date</span>}
      </button>
      {value && !required && !disabled && (
        <button type="button" aria-label="Clear date" className="absolute right-2 top-2 p-1 text-stone-500" onClick={() => select("")}><X size={14} /></button>
      )}
      <input ref={validity} tabIndex={-1} aria-hidden="true" className="sr-only" disabled={disabled}
        value={value} onChange={() => {}} required={required}
        onInvalid={e => { e.preventDefault(); setTouched(true); trigger.current?.focus(); }} />
      {touched && error && !disabled && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
      {open && createPortal(
        <div role="dialog" aria-label="Choose date" tabIndex={-1} ref={panel}
          className="fixed z-[150] max-h-[calc(100dvh-16px)] w-72 max-w-[calc(100vw-16px)] overflow-auto rounded-xl border border-stone-200/90 bg-white/95 p-3 text-sm text-stone-800 tabular-nums shadow-[0_12px_32px_rgba(20,21,23,0.10)] outline-none backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between font-medium">
            <button type="button" aria-label="Previous month" className={action} disabled={year <= start && month === 0} onClick={() => setCursor(new Date(year, month - 1))}><ChevronLeft size={16} /></button>
            <select aria-label="Month" value={month} onChange={e => setCursor(new Date(year, Number(e.target.value)))}>
              {monthNames.map((name, i) => <option key={name} value={i}>{name}</option>)}
            </select>
            <select aria-label="Year" value={year} onChange={e => setCursor(new Date(Number(e.target.value), month))}>
              {Array.from({ length: end - start + 1 }, (_, i) => <option key={i}>{start + i}</option>)}
            </select>
            <button type="button" aria-label="Next month" className={action} disabled={year >= end && month === 11} onClick={() => setCursor(new Date(year, month + 1))}><ChevronRight size={16} /></button>
          </div>
          <div className="grid h-56 grid-cols-7 grid-rows-7 place-items-center">
            {"Su Mo Tu We Th Fr Sa".split(" ").map(d => <span key={d} className="text-xs text-stone-500">{d}</span>)}
            {Array.from({ length: first + days }, (_, i) => {
              const day = i - first + 1;
              if (day < 1) return <span key={i} />;
              const date = year + "-" + pad(month + 1) + "-" + pad(day);
              return <button key={i} type="button" disabled={blocked(date)} aria-label={date} aria-pressed={date === value}
                onClick={() => select(date)}
                className={"size-8 rounded-md disabled:text-[#C4C6C8] " + (value === date ? "bg-stone-900 text-white" : "enabled:hover:bg-stone-100") + (date === today ? " ring-1 ring-stone-300" : "")}>{day}</button>;
            })}
          </div>
          <div className="mt-2 flex justify-between border-t border-stone-200 pt-1 text-xs font-medium">
            <button type="button" className={action} disabled={blocked(today)} onClick={() => select(today)}>Today</button>
            {!required && <button type="button" className={action} onClick={() => select("")}>Clear</button>}
          </div>
        </div>, document.body)}
    </div>
  );
}
