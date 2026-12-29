import { useState } from "react";
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";
import { Plus } from "lucide-react";
import { useHospitalScope } from "@/context/HospitalScopeContext";
import { useDirectorate, emptyMetrics } from "@/hooks/useDirectorate";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { StatCard } from "@/components/ui/StatCard";
import { Button, inputClass } from "@/components/ui/Form";
import { Tabs } from "@/components/ui/Tabs";
import { usePieHover } from "@/components/ui/ChartTooltip";
import { todayEditorial, formatCurrency } from "@/lib/format";
import { formatCount } from "@/lib/display";
import { HospitalModal } from "./HospitalModal";
import type { HospitalRow } from "@/types/bmamms";

type Row = ReturnType<typeof emptyMetrics> & { hospital: HospitalRow };
const metrics = [
  { key: "value", label: "Asset value", unit: "INR" },
  { key: "active", label: "Active assets", unit: "asset" },
  { key: "calls", label: "Open calls", unit: "call" },
  { key: "overdue", label: "Overdue PM", unit: "schedule" },
  { key: "unlogged", label: "No usage logged", unit: "asset" },
] as const;

function Comparison({ rows }: { rows: Row[] }) {
  const [metric, setMetric] = useState<typeof metrics[number]["key"]>("value");
  const unit = metrics.find(m => m.key === metric)!.unit;
  const data = rows.map(r => ({ label: r.hospital.code, color: "#115E59", value: r[metric] }));
  const hover = usePieHover(data, unit);
  return (
    <section className="overview-card gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold">Hospital comparison</h2>
        <Tabs tabs={metrics} active={metric} onChange={setMetric} ariaLabel="Compare hospitals" />
      </div>
      <div className="max-h-96 overflow-auto">
        <div style={{ height: Math.max(145, rows.length * 48 + 35) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={data} margin={{ top: 4, right: 25, bottom: 0, left: 0 }}>
              <CartesianGrid horizontal={false} stroke="#EBEBE7" />
              <XAxis type="number" tickLine={false} axisLine={false} fontSize={11} allowDecimals={false}
                tickFormatter={value => unit === "INR" ? "₹" + Number(value).toLocaleString("en-IN",{ notation: "compact" }) : String(value)} />
              <YAxis type="category" dataKey="label" fontSize={12} width={96} axisLine={false} tickLine={false} />
              <Bar dataKey="value" barSize={18} isAnimationActive={false} {...hover.events}>
                {data.map((d,i) => <Cell key={d.label} style={hover.style(i)} fill={d.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          {hover.tooltip}
        </div>
      </div>
      <p className="text-xs text-stone-500">Use these comparisons for manual reallocation planning. Equipment transfers stay within a hospital.</p>
    </section>
  );
}

function DirectoryRow({ row, edit }: { row: Row; edit: () => void }) {
  const { setActiveHospital } = useHospitalScope();
  const h = row.hospital;
  const values = [
    ["Active / total", row.active + " / " + row.assets],
    ["Asset value", formatCurrency(row.value)],
    ["Open calls", row.calls],
    ["PM due / overdue", row.due + " / " + row.overdue],
    ["Calibration due", row.calibration],
    ["Low / unlogged", row.lowUse + " / " + row.unlogged],
  ];
  return (
    <div className="group relative border-t border-stone-200/90 transition-colors hover:bg-[#FAFAF8]/85 hover:backdrop-blur-xl focus-within:bg-stone-50">
      <button type="button" onClick={() => setActiveHospital(h.hospital_id)}
        className="grid w-full grid-cols-2 items-center gap-3 px-5 py-4 text-left text-sm tabular-nums lg:grid-cols-[2.4fr_1fr_1.3fr_0.85fr_1.1fr_1fr_1fr] lg:pr-16">
        <span className="col-span-2 min-w-0 pr-10 lg:col-span-1 lg:pr-0">
          <strong className="block font-semibold text-stone-900 group-hover:text-[#115E59]">{h.name}</strong>
          <span className="mt-1 block text-xs text-stone-500">{[h.code,h.city,!h.is_active && "Inactive"].filter(Boolean).join(" · ")}</span>
        </span>
        {values.map(([label,value]) => <span key={label} className="min-w-0 wrap-anywhere lg:text-right">
          <span className="block text-xs text-stone-500 lg:sr-only">{label}</span>{value}
        </span>)}
      </button>
      <button type="button" onClick={edit} aria-label={"Edit " + h.code}
        className="absolute top-4 right-4 p-1 text-xs font-semibold text-teal-800 hover:underline lg:top-1/2 lg:-translate-y-1/2">Edit</button>
    </div>
  );
}

export function ExecutiveOverview() {
  const { hospitals, refreshHospitals } = useHospitalScope();
  const { stats, loading, refresh, error } = useDirectorate();
  const [search,setSearch] = useState("");
  const [editor,setEditor] = useState<HospitalRow | "new" | null>(null);
  const rows = hospitals.map(hospital => ({ hospital, ...(stats?.get(hospital.hospital_id) ?? emptyMetrics()) }));
  const filtered = rows.filter(({hospital:h}) => [h.name,h.code,h.city,h.address].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const total = (key: keyof ReturnType<typeof emptyMetrics>) => rows.reduce((n,r) => n+r[key],0);
  const pending = !stats || !hospitals.length;
  return (
    <div data-refresh-scope className="space-y-5 text-stone-900">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.13em] text-[#115E59] uppercase">Directorate overview</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight">All Hospitals</h1>
          <p className="mt-1 text-sm text-stone-500">{todayEditorial()}</p>
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton disabled={loading} onRefresh={async () => (await Promise.all([refreshHospitals(),refresh()])).every(Boolean)} />
          <Button icon={<Plus size={16} />} onClick={() => setEditor("new")}>Add hospital</Button>
        </div>
      </header>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <div className="kpi-strip max-sm:grid-cols-2">
        <StatCard loading={pending} label="Active hospitals" value={hospitals.filter(h=>h.is_active).length} hint={"Of " + hospitals.length + " registered"} />
        <StatCard loading={pending} label="Total assets" value={total("assets")} hint={pending ? "" : total("active") + " active"} />
        <StatCard loading={pending} label="Open calls" value={total("calls")} hint={pending ? "" : total("critical") + " critical"} />
        <StatCard loading={pending} label="Maintenance due" value={total("due")} hint="Next 30 days" />
        <StatCard loading={pending} label="Low-stock spares" value={total("lowStock")} hint="At or below reorder level" />
      </div>
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="font-serif text-xl font-semibold">Hospital directory</h2>
          <input className={inputClass + " sm:max-w-xs"} type="search" aria-label="Search hospitals"
            placeholder="Search name, code or city" value={search} onChange={e=>setSearch(e.target.value)} />
        </div>
        <div className="hidden grid-cols-[2.4fr_1fr_1.3fr_0.85fr_1.1fr_1fr_1fr] items-end gap-3 pb-3 pl-5 pr-16 text-right text-xs font-medium text-stone-500 lg:grid">
          <span className="text-left">Hospital</span><span>Active / total</span><span>Asset value</span><span>Open calls</span>
          <span>PM due / overdue</span><span>Calibration due</span><span>Low / unlogged</span>
        </div>
        {pending ? <p className="p-5 text-sm">{error ? "Metrics unavailable" : "Reading hospitals..."}</p>
          : filtered.map(row => <DirectoryRow key={row.hospital.hospital_id} row={row} edit={() => setEditor(row.hospital)} />)}
        {!pending && !filtered.length && <p className="px-5 py-3 text-sm">No matching hospitals.</p>}
        <p className="border-t border-stone-200 px-5 py-3 text-xs leading-relaxed text-stone-500">
          {formatCount(filtered.length,"hospital")} shown. PM due covers the next 30 days. Calibration includes overdue certificates and those due within 30 days.
          Low use means 1 or 2 logged days in the past 30. Unlogged active units need review before assuming they are idle.
        </p>
      </section>
      {!pending && filtered.length > 0 && <Comparison rows={filtered} />}
      {editor && <HospitalModal hospital={editor === "new" ? undefined : editor} close={() => setEditor(null)}
        saved={code => { setEditor(null); setSearch(code); void refresh(); }} />}
    </div>
  );
}
