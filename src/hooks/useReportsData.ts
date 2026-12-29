import { allPages } from "@/lib/paging";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase } from "@/lib/supabase";
import type {
  AssetPaymentRow,
  AssetRow,
  AssetTransferRow,
  AuditLogRow,
  BreakdownTicketRow,
  BuildingLocationRow,
  CalibrationRow,
  DecommissioningRow,
  DepartmentRow,
  GatePassRow,
  HospitalRow,
  IndentRow,
  MasterCatalogRow,
  PmLogRow,
  PmScheduleRow,
  PurchaseOrderRow,
  SpareRow,
  SpareTransactionRow,
  UserRow,
  UtilizationLogRow,
  VendorRow,
} from "@/types/bmamms";

export type ReportMaps = {
  catalog: Map<string, MasterCatalogRow>;
  department: Map<string, DepartmentRow>;
  vendor: Map<string, VendorRow>;
  user: Map<string, UserRow>;
  asset: Map<string, AssetRow>;
};

export type ReportScope = { mode: "hospital" | "department" | "all"; label: string };

export type ReportsData = {
  hospital: HospitalRow | null;
  assets: AssetRow[];
  catalogs: MasterCatalogRow[];
  departments: DepartmentRow[];
  locations: BuildingLocationRow[];
  vendors: VendorRow[];
  users: UserRow[];
  indents: IndentRow[];
  purchaseOrders: PurchaseOrderRow[];
  payments: AssetPaymentRow[];
  pmSchedules: PmScheduleRow[];
  pmLogs: PmLogRow[];
  tickets: BreakdownTicketRow[];
  gatePasses: GatePassRow[];
  calibrations: CalibrationRow[];
  spares: SpareRow[];
  spareTransactions: SpareTransactionRow[];
  transfers: AssetTransferRow[];
  decommissions: DecommissioningRow[];
  utilization: UtilizationLogRow[];
  auditLogs: AuditLogRow[];
  maps: ReportMaps;
  scope: ReportScope;
};

/**
 * Read-only reporting dataset. Every Stage-1..4 table is loaded once and shared
 * by the 13 report builders, so switching reports does not re-query Supabase.
 * DEPT_HOD is scoped to their department; every other reporting role is
 * hospital-wide, matching the Stage-4 page rules.
 */
export function useReportsData(hospitalId: string | null, appUser: UserRow | null) {
  const [data, setData] = useState<ReportsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setData(null);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      if (viewerRole === "DEPT_HOD" && !viewerDepartment) {
        setData(null);
        throw new Error("A department assignment is required.");
      }
      const combined = hospitalId === "ALL" && viewerRole === "SUPER_ADMIN";
      const scope = combined ? {} : { hospital_id: hospitalId };
      const [
        hospitalResult,
        assetResult,
        catalogResult,
        departmentResult,
        locationResult,
        vendorResult,
        userResult,
        indentResult,
        poResult,
        paymentResult,
        pmScheduleResult,
        pmLogResult,
        ticketResult,
        gatePassResult,
        calibrationResult,
        spareResult,
        spareTxnResult,
        transferResult,
        decommissionResult,
        utilizationResult,
        auditResult,
      ] = await Promise.all([
        combined ? null : supabase.from("hospitals").select("*").eq("hospital_id", hospitalId).maybeSingle(),
        allPages((start, end) => supabase.from("assets").select("*")
          .match(scope).eq("is_deleted", false).order("permanent_asset_code", { ascending: true }).order("asset_id").range(start, end)),
        allPages((start, end) => supabase.from("master_equipment_catalog").select("*")
          .match(scope).eq("is_deleted", false).order("catalog_id").range(start, end)),
        allPages((start, end) => supabase.from("departments").select("*")
          .match(scope).eq("is_deleted", false).order("department_id").range(start, end)),
        allPages((start, end) => supabase.from("buildings_locations").select("*")
          .match(scope).eq("is_deleted", false).order("location_id").range(start, end)),
        allPages((start, end) => supabase.from("vendors_agencies").select("*")
          .match(scope).eq("is_deleted", false).order("vendor_id").range(start, end)),
        allPages((start, end) => supabase.from("users").select("*")
          .match(scope).eq("is_deleted", false).order("user_id").range(start, end)),
        allPages((start, end) => supabase.from("equipment_indents").select("*")
          .match(scope).eq("is_deleted", false).order("created_at", { ascending: false }).order("indent_id").range(start, end)),
        allPages((start, end) => supabase.from("purchase_orders").select("*")
          .match(scope).eq("is_deleted", false).order("po_date", { ascending: false }).order("po_id").range(start, end)),
        allPages((start, end) => supabase.from("asset_payments").select("*")
          .match(scope).eq("is_deleted", false).order("payment_id").range(start, end)),
        allPages((start, end) => supabase.from("pm_schedules").select("*")
          .match(scope).eq("is_deleted", false).order("scheduled_date", { ascending: true }).order("schedule_id").range(start, end)),
        allPages((start, end) => supabase.from("pm_logs").select("*")
          .match(scope).eq("is_deleted", false).order("pm_log_id").range(start, end)),
        allPages((start, end) => supabase.from("breakdown_tickets").select("*")
          .match(scope).eq("is_deleted", false).order("reported_at", { ascending: false }).order("ticket_id").range(start, end)),
        allPages((start, end) => supabase.from("gate_passes").select("*")
          .match(scope).eq("is_deleted", false).order("outward_date", { ascending: false }).order("gate_pass_id").range(start, end)),
        allPages((start, end) => supabase.from("calibration_records").select("*")
          .match(scope).eq("is_deleted", false).order("calibrated_date", { ascending: false }).order("calibration_id").range(start, end)),
        allPages((start, end) => supabase.from("spares_inventory").select("*")
          .match(scope).eq("is_deleted", false).order("spare_name", { ascending: true }).order("spare_id").range(start, end)),
        allPages((start, end) => supabase.from("spare_transactions").select("*")
          .match(scope).order("transacted_at", { ascending: false }).order("spare_txn_id").range(start, end)),
        allPages((start, end) => supabase.from("asset_transfers").select("*")
          .match(scope).eq("is_deleted", false).order("effective_from", { ascending: false }).order("transfer_id").range(start, end)),
        allPages((start, end) => supabase.from("decommissioning_records").select("*")
          .match(scope).eq("is_deleted", false).order("created_at", { ascending: false }).order("decommission_id").range(start, end)),
        allPages((start, end) => supabase.from("daily_utilization_logs").select("*")
          .match(scope).eq("is_deleted", false).order("log_date", { ascending: false }).order("utilization_id").range(start, end)),
        allPages((start, end) => supabase.from("audit_logs").select("*")
          .match(scope).order("created_at", { ascending: false }).order("audit_id").range(start, end)),
      ]);

      if (hospitalResult?.error) throw new Error(hospitalResult.error.message);
      if (requestId !== requestRef.current) return;

      const catalogRows = catalogResult;
      const departmentRows = departmentResult;
      const vendorRows = vendorResult;
      const userRows = userResult;
      const assetRows = assetResult;
      const indentRows = indentResult;
      const poRows = poResult;

      const deptScoped = viewerRole === "DEPT_HOD" && viewerDepartment;
      const departmentId = deptScoped ? viewerDepartment : null;

      const scopedAssets = departmentId
        ? assetRows.filter((asset) => asset.current_department_id === departmentId)
        : assetRows;
      const scopedAssetIds = new Set(scopedAssets.map((asset) => asset.asset_id));

      const scopedIndents = departmentId
        ? indentRows.filter((indent) => indent.department_id === departmentId)
        : indentRows;
      const scopedIndentIds = new Set(scopedIndents.map((indent) => indent.indent_id));

      const scopedPos = departmentId
        ? poRows.filter((po) => scopedIndentIds.has(po.indent_id))
        : poRows;
      const scopedPoIds = new Set(scopedPos.map((po) => po.po_id));

      const scopedTickets = departmentId
        ? (ticketResult).filter((ticket) => ticket.department_id === departmentId)
        : (ticketResult);

      const scopedTransfers = departmentId
        ? (transferResult).filter(
            (transfer) =>
              transfer.from_department_id === departmentId || transfer.to_department_id === departmentId,
          )
        : (transferResult);

      const scopedUtilization = departmentId
        ? (utilizationResult).filter((log) => log.department_id === departmentId)
        : (utilizationResult);

      const scopedGatePasses = departmentId
        ? (gatePassResult).filter((pass) => scopedAssetIds.has(pass.asset_id))
        : (gatePassResult);

      const scopedCalibrations = departmentId
        ? (calibrationResult).filter((record) => scopedAssetIds.has(record.asset_id))
        : (calibrationResult);

      const scopedPmSchedules = departmentId
        ? (pmScheduleResult).filter((schedule) => scopedAssetIds.has(schedule.asset_id))
        : (pmScheduleResult);

      const scopedPmLogs = departmentId
        ? (pmLogResult).filter((log) => scopedAssetIds.has(log.asset_id))
        : (pmLogResult);

      const scopedPayments = departmentId
        ? (paymentResult).filter((payment) => scopedPoIds.has(payment.po_id))
        : (paymentResult);

      const scopedDecommissions = departmentId
        ? (decommissionResult).filter((record) => scopedAssetIds.has(record.asset_id))
        : (decommissionResult);

      const assetMap = new Map(scopedAssets.map((asset) => [asset.asset_id, asset]));
      const auditRows = auditResult;
      const visibleEntities: Record<string, Set<string>> = {
        assets: scopedAssetIds,
        equipment_indents: scopedIndentIds,
        breakdown_tickets: new Set(scopedTickets.map(ticket => ticket.ticket_id)),
        asset_transfers: new Set(scopedTransfers.map(transfer => transfer.transfer_id)),
        decommissioning_records: new Set(scopedDecommissions.map(record => record.decommission_id)),
      };
      const departmentMap = new Map(departmentRows.map((row) => [row.department_id, row]));

      setData({
        hospital: hospitalResult?.data ?? null,
        assets: scopedAssets,
        catalogs: catalogRows,
        departments: departmentRows,
        locations: locationResult,
        vendors: vendorRows,
        users: userRows,
        indents: scopedIndents,
        purchaseOrders: scopedPos,
        payments: scopedPayments,
        pmSchedules: scopedPmSchedules,
        pmLogs: scopedPmLogs,
        tickets: scopedTickets,
        gatePasses: scopedGatePasses,
        calibrations: scopedCalibrations,
        spares: spareResult,
        spareTransactions: spareTxnResult,
        transfers: scopedTransfers,
        decommissions: scopedDecommissions,
        utilization: scopedUtilization,
        auditLogs: departmentId
          ? auditRows.filter(log => visibleEntities[log.entity_table]?.has(log.entity_id))
          : auditRows,
        maps: {
          catalog: new Map(catalogRows.map((row) => [row.catalog_id, row])),
          department: departmentMap,
          vendor: new Map(vendorRows.map((row) => [row.vendor_id, row])),
          user: new Map(userRows.map((row) => [row.user_id, row])),
          asset: assetMap,
        },
        scope: {
          mode: combined ? "all" : departmentId ? "department" : "hospital",
          label: combined ? "All Hospitals" : departmentId
            ? (departmentMap.get(departmentId)?.dept_name ?? "Your department")
            : (hospitalResult?.data?.name ?? "Hospital-wide"),
        },
      });
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load the reporting dataset.");
      return false;
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  return {
    data,
    loading,
    error,
    refresh: load,
  };
}
