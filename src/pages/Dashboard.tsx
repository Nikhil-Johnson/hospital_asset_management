import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useDashboardOverview } from "@/hooks/useDashboardOverview";
import { Banner } from "@/components/ui/Feedback";
import { CREATE_SERVICE_CALL_ROLES, type NavKey } from "@/config/navigation";
import { firstName, greeting, todayEditorial } from "@/lib/format";
import { NeedsAttention } from "@/pages/dashboard/NeedsAttention";
import {
  AssetsWidget,
  MaintenanceWidget,
  ProcurementWidget,
  SparesWidget,
  TicketsWidget,
  TransfersWidget,
  UtilizationWidget,
} from "@/pages/dashboard/DashboardWidgets";

const KPI_GRID: Record<number, string> = {
  1: "lg:grid-cols-1",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
};

export function Dashboard() {
  const { appUser, role, hospitalName, canAccess } = useAuth();
  const { stats, loading, error, refresh } = useDashboardStats(appUser);
  const overview = useDashboardOverview(appUser?.hospital_id ?? null, appUser);

  const departmentNames = new Map(
    overview.data.departments.map((department) => [department.department_id, department.dept_name]),
  );
  const liveError = error ?? overview.error;
  const busy = loading || overview.loading;
  const showProcurementValue = role === "ACCOUNTS_ADMIN" || role === "SUPER_ADMIN";
  const canCreateCall = role ? CREATE_SERVICE_CALL_ROLES.includes(role) : false;
  const canOpen = (key: NavKey) => canAccess(key);
  const showPm = canOpen("pm");
  const showTickets = canOpen("tickets");
  const showProcurement = canOpen("procurement");

  const refreshAll = () => {
    void refresh();
    void overview.refresh();
  };

  const metrics = [
    {
      key: "assets",
      label: "Active assets",
      value: stats.assetsActive,
      caption: `of ${stats.assetsTotal} total`,
      visible: true,
    },
    {
      key: "tickets",
      label: "Open service calls",
      value: stats.openTickets,
      caption: stats.criticalTickets > 0 ? `${stats.criticalTickets} critical` : "None critical",
      visible: canOpen("tickets"),
    },
    {
      key: "procurement",
      label: "Pending indents",
      value: stats.pendingIndents,
      caption: "Pending HOD and Principal approval",
      visible: canOpen("procurement"),
    },
    {
      key: "pm",
      label: "Maintenance due",
      value: stats.pmDue30,
      caption: "Next 30 days",
      visible: canOpen("pm"),
    },
    {
      key: "spares",
      label: "Low-stock spares",
      value: stats.lowStockSpares,
      caption: "Items at or below reorder level",
      visible: canOpen("spares"),
    },
  ].filter((metric) => metric.visible);

  const name = firstName(appUser?.full_name);
  const viewAllHref = canOpen("tickets") ? "/tickets" : "/procurement";

  return (
    <div className="space-y-6">
      <header className="border-b border-stone-200 pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#115E59]">
              {hospitalName} / Biomedical Wing
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">
              {greeting()}
              {name ? `, ${name}` : ""}.
            </h1>
            <p className="mt-1.5 text-sm text-stone-600">{todayEditorial()}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshAll}
              disabled={busy}
              aria-label="Refresh dashboard"
              className="grid size-9 place-items-center rounded-md border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
            </button>
            {canCreateCall ? (
              <Link
                to="/tickets?new=1"
                className="inline-flex items-center rounded-md bg-[#115E59] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0F4C48]"
              >
                + New service call
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <section
        aria-label="Key metrics"
        className={`grid grid-cols-2 divide-y divide-stone-200 border-b border-stone-200 [&>*:nth-child(2)]:border-t-0 lg:divide-x lg:divide-y-0 ${
          KPI_GRID[metrics.length] ?? "lg:grid-cols-5"
        }`}
      >
        {metrics.map((metric) => (
          <div key={metric.key} className="px-4 py-5 lg:px-6 lg:first:pl-0 lg:last:pr-0">
            <p className="text-xs font-medium text-stone-600">{metric.label}</p>
            <p className="mt-1.5 text-3xl font-semibold tracking-tight text-stone-900 tabular-nums">
              {loading ? (
                <span className="inline-block h-8 w-12 animate-pulse bg-stone-200/70" />
              ) : (
                metric.value
              )}
            </p>
            <p className="mt-1 text-xs text-stone-500">{metric.caption}</p>
          </div>
        ))}
      </section>

      {liveError ? (
        <Banner tone="danger" title="Live data could not be loaded">
          {liveError}. If this persists, re-run the session or check RLS in Supabase.
        </Banner>
      ) : null}

      <NeedsAttention
        data={overview.data}
        departmentNames={departmentNames}
        loading={overview.loading}
        viewAllHref={viewAllHref}
      />

      <div>
        {canOpen("utilization") ? (
          <UtilizationWidget data={overview.data} loading={overview.loading} />
        ) : null}

        <div className="grid grid-cols-1 border-t border-stone-200 lg:grid-cols-2 lg:gap-x-10 lg:divide-x lg:divide-stone-200">
          <div className={`min-w-0 ${showPm ? "" : "lg:col-span-2"}`}>
            <AssetsWidget data={overview.data} departmentNames={departmentNames} loading={overview.loading} />
          </div>
          {showPm ? (
            <div className="min-w-0 lg:pl-10">
              <MaintenanceWidget
                data={overview.data}
                showCalibration={canOpen("calibration")}
                loading={overview.loading}
              />
            </div>
          ) : null}
        </div>

        {showTickets || showProcurement ? (
          <div className="grid grid-cols-1 border-t border-stone-200 lg:grid-cols-2 lg:gap-x-10 lg:divide-x lg:divide-stone-200">
            {showTickets ? (
              <div className={`min-w-0 ${showProcurement ? "" : "lg:col-span-2"}`}>
                <TicketsWidget data={overview.data} loading={overview.loading} />
              </div>
            ) : null}
            {showProcurement ? (
              <div className={`min-w-0 ${showTickets ? "lg:pl-10" : "lg:col-span-2"}`}>
                <ProcurementWidget
                  data={overview.data}
                  showValue={showProcurementValue}
                  loading={overview.loading}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {canOpen("spares") ? <SparesWidget data={overview.data} loading={overview.loading} /> : null}

        {canOpen("transfers") ? <TransfersWidget data={overview.data} loading={overview.loading} /> : null}
      </div>
    </div>
  );
}
