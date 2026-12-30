import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import { useHospitalScope } from "@/context/HospitalScopeContext";

export function HospitalSwitcher() {
  const { hospitals, activeHospitalId, activeHospital, setActiveHospital } = useHospitalScope();
  const [open, toggle] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) { if (!root.current?.contains(e.target as Node)) toggle(false); }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") { toggle(false); root.current?.querySelector("button")?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const options = [{ hospital_id: "ALL", name: "All Hospitals", code: "", city: "" }, ...hospitals];
  return (
    <div ref={root} className="relative min-w-0">
      <button type="button" aria-expanded={open} aria-label={"Switch hospital, " + (activeHospital?.name ?? "All Hospitals")}
        className="flex h-8 max-w-full items-center gap-1 rounded-md border border-stone-200 bg-white/75 px-2 text-xs font-semibold text-teal-900 hover:bg-white"
        onClick={() => { setQuery(""); toggle(!open); }}>
        <span className="max-w-24 truncate">{activeHospital?.code ?? "All Hospitals"}</span><ChevronDown className="size-3.5 shrink-0" />
      </button>
      {open && <div className="nav-glass fixed inset-x-3 top-14 z-50 max-h-[70dvh] overflow-auto p-1.5 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80">
        {hospitals.length > 5 && <input autoFocus type="search" aria-label="Find hospital" placeholder="Search hospitals"
          className="mb-1 w-full border-b border-stone-200 p-2 text-sm outline-none" value={query} onChange={e => setQuery(e.target.value)} />}
        {options.filter(h => h.hospital_id === "ALL" || [h.name,h.code,h.city].join(" ").toLowerCase().includes(query.trim().toLowerCase())).map(h =>
          <button type="button" key={h.hospital_id} aria-pressed={activeHospitalId === h.hospital_id}
            onClick={() => { toggle(false); setActiveHospital(h.hospital_id); }}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-stone-900/5 aria-pressed:font-semibold aria-pressed:text-[#115E59]">
            <span>{h.name}{h.code && <small className="block font-normal text-stone-500">{[h.code,h.city].filter(Boolean).join(" · ")}</small>}</span>
            {activeHospitalId === h.hospital_id && <Check className="size-4 shrink-0" />}
          </button>)}
      </div>}
    </div>
  );
}
