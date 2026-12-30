import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import { NeedsAttention } from "@/pages/dashboard/NeedsAttention";
import { MaintenanceCard } from "@/pages/dashboard/MaintenanceDonut";
import type { AttentionItem } from "@/pages/dashboard/dashboardModel";

export function PrioritiesTab({
  data,
  items,
  loading,
  showAttention,
  showMaintenance,
}: {
  data: DashboardOverviewData;
  items: AttentionItem[];
  loading: boolean;
  showAttention: boolean;
  showMaintenance: boolean;
}) {
  return (
    <div
      className={
        showAttention && showMaintenance
          ? "grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]"
          : "grid grid-cols-1 gap-4"
      }
    >
      {showAttention ? (
        <NeedsAttention items={items} loading={loading} />
      ) : null}
      {showMaintenance ? <MaintenanceCard data={data} loading={loading} /> : null}
    </div>
  );
}
