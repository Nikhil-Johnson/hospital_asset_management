import { DEPARTMENT_SCOPED_ROLES } from "@/lib/constants";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase, workspaceId } from "@/lib/supabase";
import { createBreakdownTicket } from "@/lib/tickets";
import type {
  AssetRow,
  DepartmentRow,
  Json,
  MasterCatalogRow,
  PmLogRow,
  PmScheduleRow,
  UserRow,
} from "@/types/bmamms";

export type PmScheduleWithRefs = PmScheduleRow & {
  asset: AssetRow | null;
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
  assignee: UserRow | null;
};

export type PmChecklistItem = { label: string; passed: boolean };

export type CompletePmInput = {
  schedule: PmScheduleWithRefs;
  performedAt: string;
  checklist: PmChecklistItem[];
  remarks: string | null;
  reportPath: string | null;
  faultDetected: boolean;
  faultDescription: string;
};

/**
 * PM queue. Scope rules (AGENTS.md §11 / Stage 4):
 * - DEPT_HOD: schedules for assets in their own department
 * - BME_STAFF: assigned to them OR unassigned
 * - BME_ENGINEER / SUPER_ADMIN / HOSPITAL_ADMIN / TECHNICIAN: hospital-wide
 */
export function usePmData(hospitalId: string | null, appUser: UserRow | null) {
  const [schedules, setSchedules] = useState<PmScheduleWithRefs[]>([]);
  const [pmLogs, setPmLogs] = useState<PmLogRow[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setSchedules([]);
      setPmLogs([]);
      setAssets([]);
      setUsers([]);
      setDepartments([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const [scheduleResult, logResult, assetResult, catalogResult, departmentResult, userResult] =
        await Promise.all([
          supabase
            .from("pm_schedules")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("scheduled_date", { ascending: true }),
          supabase
            .from("pm_logs")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("performed_at", { ascending: false }),
          supabase
            .from("assets")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false),
          supabase
            .from("master_equipment_catalog")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false),
          supabase
            .from("departments")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false),
          supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
        ]);

      for (const result of [
        scheduleResult,
        logResult,
        assetResult,
        catalogResult,
        departmentResult,
        userResult,
      ]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const deptScoped = DEPARTMENT_SCOPED_ROLES.includes(viewerRole);
      const assetRows = assetResult.data ?? [];
      const catalogMap = new Map((catalogResult.data ?? []).map((row) => [row.catalog_id, row]));
      const departmentMap = new Map(
        (departmentResult.data ?? []).map((row) => [row.department_id, row]),
      );
      const userMap = new Map((userResult.data ?? []).map((row) => [row.user_id, row]));
      const assetMap = new Map(assetRows.map((row) => [row.asset_id, row]));

      const enriched = (scheduleResult.data ?? []).map((schedule) => {
        const asset = assetMap.get(schedule.asset_id) ?? null;
        return {
          ...schedule,
          asset,
          catalog: asset ? (catalogMap.get(asset.catalog_id) ?? null) : null,
          department: asset ? (departmentMap.get(asset.current_department_id) ?? null) : null,
          assignee: schedule.assigned_to ? (userMap.get(schedule.assigned_to) ?? null) : null,
        };
      });

      const scoped = enriched.filter((schedule) => {
        if (deptScoped) {
          return schedule.asset?.current_department_id === viewerDepartment;
        }
        if (viewerRole === "BME_STAFF") {
          return schedule.assigned_to === null || schedule.assigned_to === viewerId;
        }
        return true;
      });

      setSchedules(scoped);
      setPmLogs(logResult.data ?? []);
      setAssets(deptScoped ? assetRows.filter(asset => asset.current_department_id === viewerDepartment) : assetRows);
      setUsers(userResult.data ?? []);
      setDepartments(departmentResult.data ?? []);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load the PM schedule.");
      return false;
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  const assignSchedule = useCallback(
    async (scheduleId: string, userId: string | null) => {
      const { error: updateError } = await supabase
        .from("pm_schedules")
        .update({ assigned_to: userId })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("schedule_id", scheduleId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const completePm = useCallback(
    async (input: CompletePmInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (!input.schedule.asset) throw new Error("This schedule has no linked asset.");
      if (input.faultDetected && input.faultDescription.trim().length < 5) {
        throw new Error("Describe the fault in at least 5 characters before creating the service call.");
      }

      let ticketId: string | null = null;

      if (input.faultDetected) {
        const ticket = await createBreakdownTicket({
          hospitalId,
          asset: input.schedule.asset,
          reportedBy: appUser.user_id,
          priority: "HIGH",
          faultDescription: input.faultDescription,
          assetStatus: "UNDER_MAINTENANCE",
        });
        ticketId = ticket.ticket_id;
      }

      const checklistSummary: Json = {
        items: input.checklist,
        report_path: input.reportPath,
        completed_on: input.performedAt.slice(0, 10),
      };

      const { error: logError } = await supabase.from("pm_logs").insert({
        hospital_id: hospitalId,
        schedule_id: input.schedule.schedule_id,
        asset_id: input.schedule.asset_id,
        performed_by: appUser.user_id,
        performed_at: input.performedAt,
        checklist_summary: checklistSummary,
        remarks: input.remarks,
        fault_detected: input.faultDetected,
        generated_ticket_id: ticketId,
      });
      if (logError) throw new Error(logError.message);

      const { error: scheduleError } = await supabase
        .from("pm_schedules")
        .update({ status: input.faultDetected ? "ESCALATED_TO_BREAKDOWN" : "COMPLETED" })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("schedule_id", input.schedule.schedule_id);
      if (scheduleError) throw new Error(scheduleError.message);

      await load();
      return ticketId;
    },
    [appUser, hospitalId, load],
  );

  return {
    schedules,
    pmLogs,
    assets,
    users,
    departments,
    loading,
    error,
    refresh: load,
    assignSchedule,
    completePm,
  };
}
