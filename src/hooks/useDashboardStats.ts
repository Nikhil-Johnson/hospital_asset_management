import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase } from "@/lib/supabase";
import { DEPARTMENT_SCOPED_ROLES } from "@/lib/constants";
import type { UserRow } from "@/types/bmamms";

export type DashboardStats = {
  assetsTotal: number;
  assetsActive: number;
  assetsUnderMaintenance: number;
  openTickets: number;
  criticalTickets: number;
  pendingIndents: number;
  pmDue30: number;
  pmOverdue: number;
  lowStockSpares: number;
};

export type DashboardScope = {
  mode: "hospital" | "department";
  label: string;
};

const EMPTY_STATS: DashboardStats = {
  assetsTotal: 0,
  assetsActive: 0,
  assetsUnderMaintenance: 0,
  openTickets: 0,
  criticalTickets: 0,
  pendingIndents: 0,
  pmDue30: 0,
  pmOverdue: 0,
  lowStockSpares: 0,
};

type CountQuery = PromiseLike<{ count: number | null; error: { message: string } | null }>;

async function runCount(query: CountQuery): Promise<number> {
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

function localIsoInDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Phase-1 dashboard counts. Hospital-wide for most roles; department-scoped for
 * DEPT_HOD / DEPT_USER / TECHNICIAN. Technicians additionally see tickets
 * assigned to them, because the seeded technician sits in BME (zero assets).
 */
export function useDashboardStats(appUser: UserRow | null) {
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);
  const [scope, setScope] = useState<DashboardScope>({ mode: "hospital", label: "Hospital-wide" });
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, hospital_id: hospitalId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setStats(EMPTY_STATS);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const isDeptRole = (DEPARTMENT_SCOPED_ROLES as readonly string[]).includes(viewerRole);
      const deptId = isDeptRole ? viewerDepartment : null;

      let scopeLabel = "Hospital-wide";
      let assetIds: string[] = [];

      if (deptId) {
        const [deptResult, assetIdResult] = await Promise.all([
          supabase.from("departments").select("dept_name, dept_code").eq("department_id", deptId).maybeSingle(),
          supabase
            .from("assets")
            .select("asset_id")
            .eq("hospital_id", hospitalId)
            .eq("current_department_id", deptId)
            .eq("is_deleted", false),
        ]);

        if (deptResult.error) throw new Error(deptResult.error.message);
        if (assetIdResult.error) throw new Error(assetIdResult.error.message);

        assetIds = (assetIdResult.data ?? []).map((row) => row.asset_id);
        scopeLabel = deptResult.data
          ? `${deptResult.data.dept_name} (${deptResult.data.dept_code})`
          : "Your department";
      }

      const assetsBase = () =>
        supabase
          .from("assets")
          .select("*", { count: "exact", head: true })
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false);

      let assetsTotalQuery = assetsBase();
      let assetsActiveQuery = assetsBase().eq("operational_status", "ACTIVE");
      let assetsMaintenanceQuery = assetsBase().in("operational_status", [
        "UNDER_MAINTENANCE",
        "EXTERNAL_SERVICE",
      ]);

      if (deptId) {
        assetsTotalQuery = assetsTotalQuery.eq("current_department_id", deptId);
        assetsActiveQuery = assetsActiveQuery.eq("current_department_id", deptId);
        assetsMaintenanceQuery = assetsMaintenanceQuery.eq("current_department_id", deptId);
      }

      const ticketsBase = () =>
        supabase
          .from("breakdown_tickets")
          .select("*", { count: "exact", head: true })
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .not("status", "in", "(RESOLVED,CLOSED)");

      let ticketsQuery = ticketsBase();
      let criticalQuery = ticketsBase().eq("priority", "CRITICAL");

      if (deptId) {
        if (viewerRole === "TECHNICIAN") {
          const assignedFilter = `department_id.eq.${deptId},assigned_to.eq.${viewerId}`;
          ticketsQuery = ticketsQuery.or(assignedFilter);
          criticalQuery = criticalQuery.or(assignedFilter);
        } else {
          ticketsQuery = ticketsQuery.eq("department_id", deptId);
          criticalQuery = criticalQuery.eq("department_id", deptId);
        }
      }

      const indentsBase = () =>
        supabase
          .from("equipment_indents")
          .select("*", { count: "exact", head: true })
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .in("status", ["PENDING_HOD", "PENDING_PRINCIPAL"]);

      let indentsQuery = indentsBase();
      if (deptId) indentsQuery = indentsQuery.eq("department_id", deptId);

      const pmBase = () =>
        supabase
          .from("pm_schedules")
          .select("*", { count: "exact", head: true })
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false);

      const skipPm = Boolean(deptId) && assetIds.length === 0;

      let pmDueQuery = pmBase().eq("status", "SCHEDULED").lte("scheduled_date", localIsoInDays(30));
      let pmOverdueQuery = pmBase().eq("status", "OVERDUE");
      if (deptId && assetIds.length > 0) {
        pmDueQuery = pmDueQuery.in("asset_id", assetIds);
        pmOverdueQuery = pmOverdueQuery.in("asset_id", assetIds);
      }

      const lowStockPromise = supabase
        .from("spares_inventory")
        .select("spare_id, current_stock, reorder_level")
        .eq("hospital_id", hospitalId)
        .eq("is_deleted", false);

      const [
        assetsTotal,
        assetsActive,
        assetsUnderMaintenance,
        openTickets,
        criticalTickets,
        pendingIndents,
        pmDue30,
        pmOverdue,
        spareResult,
      ] = await Promise.all([
        runCount(assetsTotalQuery),
        runCount(assetsActiveQuery),
        runCount(assetsMaintenanceQuery),
        runCount(ticketsQuery),
        runCount(criticalQuery),
        runCount(indentsQuery),
        skipPm ? Promise.resolve(0) : runCount(pmDueQuery),
        skipPm ? Promise.resolve(0) : runCount(pmOverdueQuery),
        lowStockPromise,
      ]);

      if (spareResult.error) throw new Error(spareResult.error.message);
      if (requestId !== requestRef.current) return;

      const lowStockSpares = (spareResult.data ?? []).filter(
        (spare) => spare.current_stock <= spare.reorder_level,
      ).length;

      setStats({
        assetsTotal,
        assetsActive,
        assetsUnderMaintenance,
        openTickets,
        criticalTickets,
        pendingIndents,
        pmDue30,
        pmOverdue,
        lowStockSpares,
      });
      setScope({ mode: deptId ? "department" : "hospital", label: scopeLabel });
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load dashboard metrics.");
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  return { stats, scope, loading, error, refresh: load };
}
