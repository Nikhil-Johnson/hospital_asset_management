import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase } from "@/lib/supabase";
import { todayIso } from "@/lib/format";
import { allPages } from "@/lib/paging";
import { addDaysToDateKey } from "@/pages/dashboard/dashboardModel";

export function emptyMetrics() {
  return { assets: 0, active: 0, value: 0, calls: 0, critical: 0, due: 0, overdue: 0,
    calibration: 0, lowStock: 0, unlogged: 0, lowUse: 0 };
}

async function readMetrics() {
  const today = todayIso();
  const start = addDaysToDateKey(today, -29);
  const end = addDaysToDateKey(today, 29);
  const [assets, calls, schedules, certificates, stock, usage] = await Promise.all([
    allPages((a,b) => supabase.from("assets").select("hospital_id,asset_id,purchase_cost,operational_status")
      .eq("is_deleted", false).order("asset_id").range(a,b)),
    allPages((a,b) => supabase.from("breakdown_tickets").select("hospital_id,priority")
      .eq("is_deleted", false).not("status","in","(RESOLVED,CLOSED)").order("ticket_id").range(a,b)),
    allPages((a,b) => supabase.from("pm_schedules").select("hospital_id,scheduled_date,status")
      .eq("is_deleted", false).in("status",["SCHEDULED","OVERDUE"]).lte("scheduled_date", end).order("schedule_id").range(a,b)),
    allPages((a,b) => supabase.from("calibration_records").select("hospital_id,asset_id,next_due_date")
      .eq("is_deleted", false).order("calibrated_date",{ascending:false}).order("created_at",{ascending:false})
      .order("calibration_id").range(a,b)),
    allPages((a,b) => supabase.from("spares_inventory").select("hospital_id,current_stock,reorder_level")
      .eq("is_deleted", false).order("spare_id").range(a,b)),
    allPages((a,b) => supabase.from("daily_utilization_logs").select("asset_id,log_date")
      .eq("is_deleted",false).gte("log_date",start).lte("log_date",today).order("utilization_id").range(a,b)),
  ]);
  const stats = new Map<string, ReturnType<typeof emptyMetrics>>();
  function row(id: string) {
    if (!stats.has(id)) stats.set(id, emptyMetrics());
    return stats.get(id)!;
  }
  const days = new Map<string, Set<string>>();
  for (const log of usage) {
    if (!days.has(log.asset_id)) days.set(log.asset_id, new Set());
    days.get(log.asset_id)!.add(log.log_date);
  }
  const ids = new Set(assets.map(a => a.asset_id));
  for (const asset of assets) {
    const result = row(asset.hospital_id);
    result.assets++;
    result.value += asset.purchase_cost ?? 0;
    if (asset.operational_status !== "ACTIVE") continue;
    result.active++;
    const count = days.get(asset.asset_id)?.size ?? 0;
    if (!count) result.unlogged++;
    else if (count <= 2) result.lowUse++;
  }
  for (const call of calls) {
    const result = row(call.hospital_id);
    result.calls++;
    if (call.priority === "CRITICAL") result.critical++;
  }
  for (const pm of schedules) {
    const result = row(pm.hospital_id);
    if (pm.scheduled_date < today || pm.status === "OVERDUE") result.overdue++;
    else result.due++;
  }
  const seen = new Set<string>();
  for (const c of certificates) {
    if (seen.has(c.asset_id) || !ids.has(c.asset_id)) continue;
    seen.add(c.asset_id);
    if (c.next_due_date && c.next_due_date <= end) row(c.hospital_id).calibration++;
  }
  for (const spare of stock) if (spare.current_stock <= spare.reorder_level) row(spare.hospital_id).lowStock++;
  return stats;
}

export function useDirectorate() {
  const [stats, setStats] = useState<Awaited<ReturnType<typeof readMetrics>>>();
  const [error, setError] = useState("");
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++version.current;
    try {
      const metrics = await readMetrics();
      if (id !== version.current) return false;
      setStats(metrics);
      setError("");
      return true;
    } catch (e) {
      if (id === version.current) setError(e instanceof Error ? e.message : "Could not load hospital metrics.");
      return false;
    }
  }, []);
  const loading = useInitialLoad(refresh);
  return { stats, error, refresh, loading };
}
