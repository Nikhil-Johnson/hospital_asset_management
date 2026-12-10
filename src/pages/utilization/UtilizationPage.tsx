import { useMemo, useState } from "react";
import { Activity, Plus, RefreshCw, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useUtilizationData } from "@/hooks/useUtilizationData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, inputClass, selectClass } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { ROLE_LABELS } from "@/config/navigation";
import { SHIFT_LABELS } from "@/lib/display";
import { formatDate, formatDateTime } from "@/lib/format";
import { LogShiftModal } from "@/pages/utilization/LogShiftModal";
import type { ShiftName } from "@/types/bmamms";

const SHIFTS: ShiftName[] = ["MORNING", "EVENING", "NIGHT", "FULL_DAY"];

export function UtilizationPage() {
  const { appUser, role, hospitalId } = useAuth();
  const data = useUtilizationData(hospitalId, appUser);

  const [search, setSearch] = useState("");
  const [shiftFilter, setShiftFilter] = useState<ShiftName | "ALL">("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [logOpen, setLogOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const canLog = role === "TECHNICIAN" || role === "BME_STAFF" || role === "BME_ENGINEER";

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.logs.filter((log) => {
      if (shiftFilter !== "ALL" && log.shift_name !== shiftFilter) return false;
      if (dateFilter && log.log_date !== dateFilter) return false;
      if (!term) return true;
      return [
        log.asset?.permanent_asset_code,
        log.catalog?.equipment_name,
        log.department?.dept_name,
        log.logger?.full_name,
        log.remarks,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [data.logs, dateFilter, search, shiftFilter]);

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return {
      total: data.logs.length,
      today: data.logs.filter((log) => log.log_date === today).length,
      hours: data.logs.reduce((sum, log) => sum + (log.operating_hours ?? 0), 0),
      cases: data.logs.reduce((sum, log) => sum + log.cases_or_scans_count, 0),
    };
  }, [data.logs]);

  const selectableAssets = useMemo(() => {
    if (!appUser) return [];
    if (role === "TECHNICIAN") {
      return data.assets.filter((asset) => asset.current_department_id === appUser.department_id);
    }
    return data.assets.filter((asset) => asset.operational_status !== "DISPOSED");
  }, [appUser, data.assets, role]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Daily Utilization Logs</h1>
            <Badge tone="clinical">Stage 4</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Shift-wise operating hours and case/scan counts. This table is deliberately free of patient identifiers — the
            log form enforces a confirmation checkbox.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void data.refresh()}
            disabled={data.loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          {canLog ? (
            <Button size="sm" icon={<Plus className="size-3.5" aria-hidden="true" />} onClick={() => setLogOpen(true)}>
              Log shift utilization
            </Button>
          ) : null}
        </div>
      </header>

      {data.error ? (
        <Banner tone="danger" title="Utilization logs could not be loaded">
          {data.error}
        </Banner>
      ) : null}
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Logs" value={stats.total} hint="Visible to your role" />
        <SummaryTile label="Logged today" value={stats.today} hint="Current date" tone="warning" />
        <SummaryTile label="Operating hours" value={stats.hours.toFixed(1)} hint="Sum across visible logs" tone="success" />
        <SummaryTile label="Cases / scans" value={stats.cases} hint="Aggregate count only" tone="neutral" />
      </div>

      <Card>
        <CardHeader
          title="Utilization register"
          description={
            role === "DEPT_HOD" || role === "DEPT_USER" || role === "TECHNICIAN"
              ? "Department-scoped shift logs for your machines."
              : "Hospital-wide shift-level utilisation."
          }
          action={<Badge tone="clinical">{filtered.length} shown</Badge>}
        />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[230px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search code, equipment, department or logger…"
                className={`${inputClass} pl-9`}
                aria-label="Search utilization logs"
              />
            </div>
            <input
              type="date"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              className={`${inputClass} w-auto`}
              aria-label="Filter by log date"
            />
            <select
              value={shiftFilter}
              onChange={(event) => setShiftFilter(event.target.value as ShiftName | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by shift"
            >
              <option value="ALL">All shifts</option>
              {SHIFTS.map((shift) => (
                <option key={shift} value={shift}>
                  {SHIFT_LABELS[shift]}
                </option>
              ))}
            </select>
            {dateFilter || shiftFilter !== "ALL" ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDateFilter("");
                  setShiftFilter("ALL");
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Activity}
              title={data.loading ? "Loading utilization logs…" : "No logs in this view"}
              description={
                data.loading
                  ? "Reading daily_utilization_logs with your role scope."
                  : canLog
                    ? "Log a shift to start tracking operating hours and throughput."
                    : "Technicians and BME staff record shift utilisation."
              }
              action={
                canLog && data.logs.length === 0 ? (
                  <Button size="sm" onClick={() => setLogOpen(true)}>
                    Log the first shift
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Shift</th>
                    <th className="px-3 py-2.5">Asset</th>
                    <th className="px-3 py-2.5">Department</th>
                    <th className="px-3 py-2.5">Operating hours</th>
                    <th className="px-3 py-2.5">Cases / scans</th>
                    <th className="px-3 py-2.5">Logged by</th>
                    <th className="px-3 py-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((log) => (
                    <tr key={log.utilization_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-xs font-semibold text-slate-800">
                        {formatDate(log.log_date)}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={log.shift_name === "FULL_DAY" ? "clinical" : "neutral"}>
                          {SHIFT_LABELS[log.shift_name]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono text-[11px] font-bold text-clinical-700">
                          {log.asset?.permanent_asset_code ?? "—"}
                        </p>
                        <p className="text-xs text-slate-700">{log.catalog?.equipment_name ?? "—"}</p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {log.department?.dept_name ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {log.operating_hours !== null ? `${log.operating_hours} h` : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-semibold text-slate-800">
                        {log.cases_or_scans_count}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">
                        {log.logger?.full_name ?? "—"}
                        <span className="block text-slate-400">{formatDateTime(log.created_at)}</span>
                      </td>
                      <td className="px-3 py-2.5 max-w-[220px] text-xs text-slate-600">
                        {log.remarks ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Banner tone="info" title="No patient data by design">
            This module records machine-level throughput only. Patient identifiers stay in the clinical systems — never
            here.
          </Banner>
        </CardBody>
      </Card>

      {logOpen ? (
        <LogShiftModal
          assets={selectableAssets}
          catalogs={data.catalogs}
          onClose={() => setLogOpen(false)}
          onSubmit={async (input) => {
            await data.logShift(input);
            setFeedback({
              tone: "success",
              message: "Shift utilisation logged. Duplicate asset/date/shift combinations are rejected.",
            });
          }}
        />
      ) : null}
    </div>
  );
}
