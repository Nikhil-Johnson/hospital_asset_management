import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase } from "@/lib/supabase";
import { DEPARTMENT_SCOPED_ROLES } from "@/lib/constants";
import { canAccessNav, type NavKey } from "@/config/navigation";
import type {
  AssetRow,
  AssetTransferRow,
  BreakdownTicketRow,
  BuildingLocationRow,
  CalibrationRow,
  DecommissioningRow,
  DepartmentRow,
  IndentRow,
  MasterCatalogRow,
  PmScheduleRow,
  PurchaseOrderRow,
  SpareRow,
  UserRow,
  UtilizationLogRow,
} from "@/types/bmamms";

export type AssetLocationSummary = Pick<
  BuildingLocationRow,
  "building_name" | "floor" | "room_ward_name"
>;

export type AssetWithLocationRow = AssetRow & {
  location: AssetLocationSummary | null;
};

export type DashboardOverviewData = {
  departments: DepartmentRow[];
  catalogs: MasterCatalogRow[];
  assets: AssetWithLocationRow[];
  pmSchedules: PmScheduleRow[];
  calibrations: CalibrationRow[];
  tickets: BreakdownTicketRow[];
  indents: IndentRow[];
  purchaseOrders: PurchaseOrderRow[];
  spares: SpareRow[];
  transfers: AssetTransferRow[];
  decommissions: DecommissioningRow[];
  utilization: UtilizationLogRow[];
};

const ASSET_SELECT = "*, location:buildings_locations(building_name, floor, room_ward_name)" as const;

const EMPTY: DashboardOverviewData = {
  departments: [],
  catalogs: [],
  assets: [],
  pmSchedules: [],
  calibrations: [],
  tickets: [],
  indents: [],
  purchaseOrders: [],
  spares: [],
  transfers: [],
  decommissions: [],
  utilization: [],
};

type RowResult<T> = { data: T[] | null; error: { message: string } | null };

async function loadRows<T>(query: PromiseLike<RowResult<T>>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

const PROCUREMENT_VISIBLE_STATUSES = ["APPROVED_FOR_PURCHASE", "PO_UPLOADED", "FULFILLED"] as const;

/**
 * Read-only snapshot data for the dashboard module overviews. Only the tables
 * behind modules the signed-in role can open are fetched, using the same
 * department scoping as each module page (DEPARTMENT_SCOPED_ROLES plus the
 * technician ticket rule and the purchase/accounts indent rule).
 */
export function useDashboardOverview(hospitalId: string | null, appUser: UserRow | null) {
  const [data, setData] = useState<DashboardOverviewData>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setData(EMPTY);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const wants = (key: NavKey) => canAccessNav(viewerRole, key);
      const isDeptRole = (DEPARTMENT_SCOPED_ROLES as readonly string[]).includes(viewerRole);
      const deptId = isDeptRole ? viewerDepartment : null;
      const restrictedProcurement =
        viewerRole === "PURCHASE_DEPT" || viewerRole === "ACCOUNTS_ADMIN";

      // Wave 1: reference data + the asset list (also the scope key for the
      // schedules, calibrations and condemnations that carry no department).
      const [departments, catalogs, assets] = await Promise.all([
        loadRows(
          supabase
            .from("departments")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("dept_name", { ascending: true }),
        ),
        loadRows(
          supabase
            .from("master_equipment_catalog")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("equipment_name", { ascending: true }),
        ),
        loadRows<AssetWithLocationRow>(
          deptId
            ? supabase
                .from("assets")
                .select(ASSET_SELECT)
                .eq("hospital_id", hospitalId)
                .eq("is_deleted", false)
                .eq("current_department_id", deptId)
            : supabase
                .from("assets")
                .select(ASSET_SELECT)
                .eq("hospital_id", hospitalId)
                .eq("is_deleted", false),
        ),
      ]);

      const assetIds = assets.map((row) => row.asset_id);

      // Wave 2: one query per accessible module, all in parallel.
      const [
        pmSchedules,
        calibrations,
        tickets,
        indents,
        purchaseOrders,
        spares,
        transfers,
        decommissions,
        utilization,
      ] = await Promise.all([
        wants("pm")
          ? loadRows(
              deptId
                ? supabase
                    .from("pm_schedules")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false)
                    .in("asset_id", assetIds)
                : supabase.from("pm_schedules").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
            )
          : Promise.resolve<PmScheduleRow[]>([]),
        wants("calibration")
          ? loadRows(
              deptId
                ? supabase
                    .from("calibration_records")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false)
                    .in("asset_id", assetIds)
                : supabase
                    .from("calibration_records")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false),
            )
          : Promise.resolve<CalibrationRow[]>([]),
        wants("tickets")
          ? loadRows(
              deptId
                ? viewerRole === "TECHNICIAN"
                  ? supabase
                      .from("breakdown_tickets")
                      .select("*")
                      .eq("hospital_id", hospitalId)
                      .eq("is_deleted", false)
                      .or(`department_id.eq.${deptId},assigned_to.eq.${viewerId}`)
                  : supabase
                      .from("breakdown_tickets")
                      .select("*")
                      .eq("hospital_id", hospitalId)
                      .eq("is_deleted", false)
                      .eq("department_id", deptId)
                : supabase
                    .from("breakdown_tickets")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false),
            )
          : Promise.resolve<BreakdownTicketRow[]>([]),
        wants("procurement")
          ? loadRows(
              restrictedProcurement
                ? supabase
                    .from("equipment_indents")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false)
                    .in("status", [...PROCUREMENT_VISIBLE_STATUSES])
                : deptId
                  ? supabase
                      .from("equipment_indents")
                      .select("*")
                      .eq("hospital_id", hospitalId)
                      .eq("is_deleted", false)
                      .eq("department_id", deptId)
                  : supabase.from("equipment_indents").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
            )
          : Promise.resolve<IndentRow[]>([]),
        wants("procurement")
          ? loadRows(
              supabase
                .from("purchase_orders")
                .select("*")
                .eq("hospital_id", hospitalId)
                .eq("is_deleted", false),
            )
          : Promise.resolve<PurchaseOrderRow[]>([]),
        wants("spares")
          ? loadRows(
              supabase
                .from("spares_inventory")
                .select("*")
                .eq("hospital_id", hospitalId)
                .eq("is_deleted", false),
            )
          : Promise.resolve<SpareRow[]>([]),
        wants("transfers")
          ? loadRows(
              deptId
                ? supabase
                    .from("asset_transfers")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false)
                    .or(`from_department_id.eq.${deptId},to_department_id.eq.${deptId}`)
                : supabase.from("asset_transfers").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
            )
          : Promise.resolve<AssetTransferRow[]>([]),
        wants("transfers")
          ? loadRows(
              deptId
                ? supabase
                    .from("decommissioning_records")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false)
                    .in("asset_id", assetIds)
                : supabase
                    .from("decommissioning_records")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false),
            )
          : Promise.resolve<DecommissioningRow[]>([]),
        wants("utilization")
          ? loadRows(
              deptId
                ? supabase
                    .from("daily_utilization_logs")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false)
                    .eq("department_id", deptId)
                    .order("log_date", { ascending: false })
                : supabase
                    .from("daily_utilization_logs")
                    .select("*")
                    .eq("hospital_id", hospitalId)
                    .eq("is_deleted", false)
                    .order("log_date", { ascending: false }),
            )
          : Promise.resolve<UtilizationLogRow[]>([]),
      ]);

      if (requestId !== requestRef.current) return;

      // Department and purchase/accounts roles only see purchase orders that
      // belong to the indents they are already allowed to see.
      const visibleIndentIds = new Set(indents.map((row) => row.indent_id));
      const scopedPurchaseOrders =
        deptId || restrictedProcurement
          ? purchaseOrders.filter((row) => visibleIndentIds.has(row.indent_id))
          : purchaseOrders;

      setData({
        departments,
        catalogs,
        assets,
        pmSchedules,
        calibrations,
        tickets,
        indents,
        purchaseOrders: scopedPurchaseOrders,
        spares,
        transfers,
        decommissions,
        utilization,
      });
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load dashboard overviews.");
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  return { data, loading, error, refresh: load };
}
