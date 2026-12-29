import { assertNumber, limits } from "@/lib/numbers";
import { DEPARTMENT_SCOPED_ROLES } from "@/lib/constants";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase } from "@/lib/supabase";
import type {
  AssetRow,
  DepartmentRow,
  MasterCatalogRow,
  ShiftName,
  UserRow,
  UtilizationLogRow,
} from "@/types/bmamms";

export type UtilizationWithRefs = UtilizationLogRow & {
  asset: AssetRow | null;
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
  logger: UserRow | null;
};

export type LogShiftInput = {
  assetId: string;
  logDate: string;
  shift: ShiftName;
  operatingHours: number | null;
  casesOrScans: number | null;
  remarks: string | null;
};

/** Shift utilisation logs — deliberately no patient identifiers. */
export function useUtilizationData(hospitalId: string | null, appUser: UserRow | null) {
  const [logs, setLogs] = useState<UtilizationWithRefs[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [catalogs, setCatalogs] = useState<MasterCatalogRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setLogs([]);
      setAssets([]);
      setCatalogs([]);
      setDepartments([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const [logResult, assetResult, catalogResult, departmentResult, userResult] =
        await Promise.all([
          supabase
            .from("daily_utilization_logs")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("log_date", { ascending: false }),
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
            .eq("is_deleted", false)
            .order("dept_name", { ascending: true }),
          supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
        ]);

      for (const result of [logResult, assetResult, catalogResult, departmentResult, userResult]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const deptScoped = DEPARTMENT_SCOPED_ROLES.includes(viewerRole);
      const assetRows = assetResult.data ?? [];
      const departmentRows = departmentResult.data ?? [];
      const assetMap = new Map(assetRows.map((row) => [row.asset_id, row]));
      const catalogMap = new Map((catalogResult.data ?? []).map((row) => [row.catalog_id, row]));
      const departmentMap = new Map(departmentRows.map((row) => [row.department_id, row]));
      const userMap = new Map((userResult.data ?? []).map((row) => [row.user_id, row]));

      const enriched = (logResult.data ?? [])
        .map((log) => {
          const asset = assetMap.get(log.asset_id) ?? null;
          return {
            ...log,
            asset,
            catalog: asset ? (catalogMap.get(asset.catalog_id) ?? null) : null,
            department: departmentMap.get(log.department_id) ?? null,
            logger: userMap.get(log.logged_by) ?? null,
          };
        })
        .filter((log) => {
          if (!deptScoped) return true;
          return log.department_id === viewerDepartment;
        });

      setLogs(enriched);
      setAssets(deptScoped ? assetRows.filter(asset => asset.current_department_id === viewerDepartment) : assetRows);
      setCatalogs(catalogResult.data ?? []);
      setDepartments(departmentRows);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load utilization logs.");
      return false;
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  const logShift = useCallback(
    async (input: LogShiftInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      const asset = assets.find((row) => row.asset_id === input.assetId);
      if (!asset) throw new Error("Select the machine being logged.");
      if (!input.logDate) throw new Error("Enter the log date.");
      if (input.operatingHours === null) {
        if (input.casesOrScans === null) throw new Error("Choose a usage metric.");
        assertNumber(input.casesOrScans, limits.cases);
      } else {
        assertNumber(input.operatingHours, limits.hours);
        if (input.casesOrScans !== null) throw new Error("Choose one usage metric per shift.");
      }

      const { error: insertError } = await supabase.from("daily_utilization_logs").insert({
        hospital_id: hospitalId,
        asset_id: asset.asset_id,
        department_id: asset.current_department_id,
        log_date: input.logDate,
        shift_name: input.shift,
        operating_hours: input.operatingHours,
        cases_or_scans_count: input.casesOrScans,
        logged_by: appUser.user_id,
        remarks: input.remarks?.trim() || null,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, assets, hospitalId, load],
  );

  return {
    logs,
    assets,
    catalogs,
    departments,
    loading,
    error,
    refresh: load,
    logShift,
  };
}
