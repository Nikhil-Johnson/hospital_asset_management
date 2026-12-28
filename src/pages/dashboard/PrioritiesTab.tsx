import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import { NeedsAttention } from "@/pages/dashboard/NeedsAttention";
import { MaintenanceCard } from "@/pages/dashboard/MaintenanceDonut";

export function PrioritiesTab({
  data,
  departmentNames,
  loading,
  showAttention,
  showMaintenance,
}: {
  data: DashboardOverviewData;
  departmentNames: Map<string, string>;
  loading: boolean;
  showAttention: boolean;
  showMaintenance: boolean;
}) {
  return (
    <div
      className={
        showAttention && showMaintenance
          ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]"
          : "grid grid-cols-1 gap-5"
      }
    >
      {showAttention ? (
        <NeedsAttention data={data} departmentNames={departmentNames} loading={loading} />
      ) : null}
      {showMaintenance ? <MaintenanceCard data={data} loading={loading} /> : null}
    </div>
  );
}
