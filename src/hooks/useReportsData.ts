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

export type ReportScope = { mode: "hospital" | "department"; label: string };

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
        supabase.from("hospitals").select("*").eq("hospital_id", hospitalId).maybeSingle(),
        supabase
          .from("assets")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("permanent_asset_code", { ascending: true }),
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
        supabase
          .from("buildings_locations")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false),
        supabase
          .from("vendors_agencies")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false),
        supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
        supabase
          .from("equipment_indents")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("created_at", { ascending: false }),
        supabase
          .from("purchase_orders")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("po_date", { ascending: false }),
        supabase
          .from("asset_payments")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false),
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
          .eq("is_deleted", false),
        supabase
          .from("breakdown_tickets")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("reported_at", { ascending: false }),
        supabase
          .from("gate_passes")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("outward_date", { ascending: false }),
        supabase
          .from("calibration_records")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("calibrated_date", { ascending: false }),
        supabase
          .from("spares_inventory")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("spare_name", { ascending: true }),
        supabase
          .from("spare_transactions")
          .select("*")
          .eq("hospital_id", hospitalId)
          .order("transacted_at", { ascending: false }),
        supabase
          .from("asset_transfers")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("effective_from", { ascending: false }),
        supabase
          .from("decommissioning_records")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("created_at", { ascending: false }),
        supabase
          .from("daily_utilization_logs")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("log_date", { ascending: false }),
        supabase
          .from("audit_logs")
          .select("*")
          .eq("hospital_id", hospitalId)
          .order("created_at", { ascending: false })
          .limit(2000),
      ]);

      for (const result of [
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
      ]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const catalogRows = catalogResult.data ?? [];
      const departmentRows = departmentResult.data ?? [];
      const vendorRows = vendorResult.data ?? [];
      const userRows = userResult.data ?? [];
      const assetRows = assetResult.data ?? [];
      const indentRows = indentResult.data ?? [];
      const poRows = poResult.data ?? [];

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
        ? (ticketResult.data ?? []).filter((ticket) => ticket.department_id === departmentId)
        : (ticketResult.data ?? []);

      const scopedTransfers = departmentId
        ? (transferResult.data ?? []).filter(
            (transfer) =>
              transfer.from_department_id === departmentId || transfer.to_department_id === departmentId,
          )
        : (transferResult.data ?? []);

      const scopedUtilization = departmentId
        ? (utilizationResult.data ?? []).filter((log) => log.department_id === departmentId)
        : (utilizationResult.data ?? []);

      const scopedGatePasses = departmentId
        ? (gatePassResult.data ?? []).filter((pass) => scopedAssetIds.has(pass.asset_id))
        : (gatePassResult.data ?? []);

      const scopedCalibrations = departmentId
        ? (calibrationResult.data ?? []).filter((record) => scopedAssetIds.has(record.asset_id))
        : (calibrationResult.data ?? []);

      const scopedPmSchedules = departmentId
        ? (pmScheduleResult.data ?? []).filter((schedule) => scopedAssetIds.has(schedule.asset_id))
        : (pmScheduleResult.data ?? []);

      const scopedPmLogs = departmentId
        ? (pmLogResult.data ?? []).filter((log) => scopedAssetIds.has(log.asset_id))
        : (pmLogResult.data ?? []);

      const scopedPayments = departmentId
        ? (paymentResult.data ?? []).filter((payment) => scopedPoIds.has(payment.po_id))
        : (paymentResult.data ?? []);

      const scopedDecommissions = departmentId
        ? (decommissionResult.data ?? []).filter((record) => scopedAssetIds.has(record.asset_id))
        : (decommissionResult.data ?? []);

      const assetMap = new Map(scopedAssets.map((asset) => [asset.asset_id, asset]));
      const auditRows = auditResult.data ?? [];
      const visibleEntities: Record<string, Set<string>> = {
        assets: scopedAssetIds,
        equipment_indents: scopedIndentIds,
        breakdown_tickets: new Set(scopedTickets.map(ticket => ticket.ticket_id)),
        asset_transfers: new Set(scopedTransfers.map(transfer => transfer.transfer_id)),
        decommissioning_records: new Set(scopedDecommissions.map(record => record.decommission_id)),
      };
      const departmentMap = new Map(departmentRows.map((row) => [row.department_id, row]));

      setData({
        hospital: hospitalResult.data ?? null,
        assets: scopedAssets,
        catalogs: catalogRows,
        departments: departmentRows,
        locations: locationResult.data ?? [],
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
        spares: spareResult.data ?? [],
        spareTransactions: spareTxnResult.data ?? [],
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
          mode: departmentId ? "department" : "hospital",
          label: departmentId
            ? (departmentMap.get(departmentId)?.dept_name ?? "Your department")
            : (hospitalResult.data?.name ?? "Hospital-wide"),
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
