import { RefreshButton } from "@/components/ui/RefreshButton";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useDashboardOverview } from "@/hooks/useDashboardOverview";
import { Banner } from "@/components/ui/Feedback";
import { CREATE_SERVICE_CALL_ROLES, type NavKey } from "@/config/navigation";
import { firstName, greeting, todayEditorial } from "@/lib/format";
import { PrioritiesTab } from "@/pages/dashboard/PrioritiesTab";
import {
  AssetsWidget,
  MaintenanceWidget,
  ProcurementWidget,
  SparesWidget,
  TicketsWidget,
  TransfersWidget,
  UtilizationWidget,
} from "@/pages/dashboard/DashboardWidgets";
import { DashboardKpiStrip, type DashboardKpiMetric } from "@/pages/dashboard/DashboardKpiStrip";
import { DashboardTabs, type DashboardTab, type DashboardTabKey } from "@/pages/dashboard/DashboardTabs";
import { buildAttentionModel, buildUtilizationModel, type Metric, type Period } from "@/pages/dashboard/dashboardModel";

const DASHBOARD_TABS: ReadonlyArray<DashboardTab> = [
  { key: "priorities", label: "Priorities" },
  { key: "asset-health", label: "Asset health" },
  { key: "utilization", label: "Utilization" },
  { key: "service-pm", label: "Service & PM" },
  { key: "procurement", label: "Procurement" },
  { key: "stock-transfers", label: "Stock & transfers" },
];

export function Dashboard() {
  const { appUser, role, hospitalId, hospitalName, canAccess } = useAuth();
  const { stats, loading, error, refresh } = useDashboardStats(hospitalId, appUser);
  const overview = useDashboardOverview(hospitalId, appUser);

  const [selectedTab, setSelectedTab] = useState<DashboardTabKey | null>(null);
  const [utilizationPeriod, setUtilizationPeriod] = useState<Period>(7);
  const [utilizationMetric, setUtilizationMetric] = useState<Metric>("hours");

  const departmentNames = useMemo(
    () => new Map(overview.data.departments.map((department) => [department.department_id, department.dept_name])),
    [overview.data.departments],
  );

  const liveError = error ?? overview.error;
  const busy = !hospitalId || loading || overview.loading;
  const showProcurementValue = role === "ACCOUNTS_ADMIN" || role === "SUPER_ADMIN";
  const canCreateCall = role ? CREATE_SERVICE_CALL_ROLES.includes(role) : false;
  const canOpen = (key: NavKey) => canAccess(key);

  const showAssets = canOpen("assets");
  const showPm = canOpen("pm");
  const showTickets = canOpen("tickets");
  const showCalibration = canOpen("calibration");
  const showProcurement = canOpen("procurement");
  const showSpares = canOpen("spares");
  const showTransfers = canOpen("transfers");
  const showUtilization = canOpen("utilization");
  const showAttention = showTickets || showProcurement;
  const showMaintenance = showPm;

  const visibility: Record<DashboardTabKey, boolean> = {
    priorities: showAttention || showMaintenance,
    "asset-health": showAssets,
    utilization: showUtilization,
    "service-pm": showPm || showTickets,
    procurement: showProcurement,
    "stock-transfers": showSpares || showTransfers,
  };
  const { data } = overview;
  const attention = useMemo(() => buildAttentionModel(data, departmentNames), [data, departmentNames]);
  const visibleTabs = DASHBOARD_TABS.filter(tab => visibility[tab.key]);

  // An unresolved or failed snapshot is not an empty queue. Only move permitted tabs.
  if (!overview.loading && !overview.error && attention.total === 0) {
    const priorities = visibleTabs.findIndex(tab => tab.key === "priorities");
    if (priorities >= 0) visibleTabs.push(...visibleTabs.splice(priorities, 1));

    const firstUseful = visibleTabs.findIndex(({ key }) => {
      switch (key) {
        case "asset-health": return data.assets.length > 0;
        case "utilization": return buildUtilizationModel(data, 7, "hours").totals.logs > 0;
        case "service-pm": return data.tickets.length + data.pmSchedules.length + data.calibrations.length > 0;
        case "procurement": return data.indents.length + data.purchaseOrders.length > 0;
        case "stock-transfers": return data.spares.length + data.transfers.length + data.decommissions.length > 0;
        case "priorities": return false;
      }
    });
    if (firstUseful > 0) visibleTabs.unshift(...visibleTabs.splice(firstUseful, 1));
  }
  const activeTab = visibleTabs.find(tab => tab.key === selectedTab)?.key ?? visibleTabs[0]?.key;

  const refreshAll = async () => {
    const results = await Promise.all([refresh(), overview.refresh()]);
    return !results.includes(false);
  };

  const metrics: Array<DashboardKpiMetric & { visible: boolean }> = [
    {
      key: "assets",
      label: "Active assets",
      value: stats.assetsActive,
      hint: `of ${stats.assetsTotal} total`,
      visible: showAssets,
      onClick: () => setSelectedTab("asset-health"),
    },
    {
      key: "tickets",
      label: "Open calls",
      value: stats.openTickets,
      hint: stats.criticalTickets > 0 ? `${stats.criticalTickets} critical` : "None critical",
      hintTone: stats.criticalTickets > 0 ? "danger" : "muted",
      visible: showTickets,
      onClick: () => setSelectedTab("service-pm"),
    },
    {
      key: "procurement",
      label: "Pending indents",
      value: stats.pendingIndents,
      hint: "HOD review and Principal approval",
      visible: showProcurement,
      onClick: () => setSelectedTab("procurement"),
    },
    {
      key: "pm",
      label: "Maintenance due",
      value: stats.pmDue30,
      hint: "Next 30 days",
      visible: showPm,
      onClick: () => setSelectedTab("service-pm"),
    },
    {
      key: "spares",
      label: "Low-stock spares",
      value: stats.lowStockSpares,
      hint: "At or below reorder level",
      visible: showSpares,
      onClick: () => setSelectedTab("stock-transfers"),
    },
  ];
  const visibleMetrics = metrics.filter((metric) => metric.visible);

  const name = firstName(appUser?.full_name);

  return (
    <div data-refresh-scope className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#115E59] uppercase">
            {hospitalName || <span aria-hidden className="block h-4 w-64 max-w-full rounded bg-stone-200/70 motion-safe:animate-pulse" />}
            <span className="mt-1 block text-xs font-medium normal-case tracking-normal text-[#115E59]">Biomedical Department</span>
          </p>
          <h1 className="mt-1.5 page-title sm:text-4xl">
            {greeting()}
            {name ? `, ${name}` : ""}.
          </h1>
          <p className="mt-1 text-sm text-stone-600">{todayEditorial()}</p>
        </div>

        <div className="flex items-center gap-2">
          <RefreshButton onRefresh={refreshAll} disabled={busy} iconOnly label="Refresh dashboard" />
          {canCreateCall ? (
            <Link
              to="/tickets?new=1"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#115E59] px-4 text-sm font-medium text-white motion-safe:transition-colors hover:bg-[#0F4C48]"
            >
              <Plus className="size-4" aria-hidden="true" />
              New service call
            </Link>
          ) : null}
        </div>
      </header>

      <DashboardKpiStrip metrics={visibleMetrics} loading={!hospitalId || loading} />

      {liveError ? (
        <Banner tone="danger" title="Live data could not be loaded">
          {liveError}. If this persists, sign in again or contact your administrator.
        </Banner>
      ) : null}

      {!hospitalId || (overview.loading && selectedTab === null) ? (
        <div role="status" aria-label="Loading dashboard sections" className="space-y-4 motion-safe:animate-pulse">
          <div className="h-9 w-96 max-w-full rounded-lg bg-stone-200/60" />
          <div className="h-44 rounded-xl bg-white/80" />
        </div>
      ) : activeTab ? (
        <div className="min-w-0">
          <DashboardTabs tabs={visibleTabs} active={activeTab} onChange={setSelectedTab} />

          <div
            key={activeTab}
            id="dashboard-tabpanel"
            role="tabpanel"
            aria-labelledby={`dashboard-tab-${activeTab}`}
            className="dashboard-panel-enter min-w-0 pt-4"
          >
            {activeTab === "priorities" ? (
              <PrioritiesTab
                data={overview.data}
                items={attention.items}
                loading={overview.loading}
                showAttention={showAttention}
                showMaintenance={showMaintenance}
              />
            ) : null}

            {activeTab === "asset-health" && showAssets ? (
              <AssetsWidget data={overview.data} departmentNames={departmentNames} loading={overview.loading} />
            ) : null}

            {activeTab === "utilization" && showUtilization ? (
              <UtilizationWidget
                data={overview.data}
                loading={overview.loading}
                period={utilizationPeriod}
                metric={utilizationMetric}
                onPeriodChange={setUtilizationPeriod}
                onMetricChange={setUtilizationMetric}
              />
            ) : null}

            {activeTab === "service-pm" ? (
              <div
                className={
                  showPm && showTickets
                    ? "grid grid-cols-1 gap-4 xl:grid-cols-2"
                    : "grid grid-cols-1 gap-4"
                }
              >
                {showPm ? (
                  <MaintenanceWidget
                    data={overview.data}
                    showCalibration={showCalibration}
                    loading={overview.loading}
                  />
                ) : null}
                {showTickets ? <TicketsWidget data={overview.data} loading={overview.loading} /> : null}
              </div>
            ) : null}

            {activeTab === "procurement" && showProcurement ? (
              <ProcurementWidget
                data={overview.data}
                showValue={showProcurementValue}
                loading={overview.loading}
              />
            ) : null}

            {activeTab === "stock-transfers" ? (
              <div className="grid grid-cols-1 gap-4">
                {showSpares ? <SparesWidget data={overview.data} loading={overview.loading} /> : null}
                {showTransfers ? <TransfersWidget data={overview.data} loading={overview.loading} /> : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
