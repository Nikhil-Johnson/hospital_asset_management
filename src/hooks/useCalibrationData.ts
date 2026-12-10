import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type {
  AssetRow,
  CalibrationRow,
  CalibrationStatus,
  DepartmentRow,
  MasterCatalogRow,
  UserRow,
  VendorRow,
} from "@/types/bmamms";

export type CalibrationWithRefs = CalibrationRow & {
  asset: AssetRow | null;
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
  agency: VendorRow | null;
  logger: UserRow | null;
};

export type RecordCalibrationInput = {
  assetId: string;
  agencyId: string | null;
  calibratedDate: string;
  nextDueDate: string | null;
  certificateNo: string | null;
  certificatePath: string | null;
};

/** Maps next_due_date to the only enum values the database accepts. */
export function calibrationStatusForDate(nextDueDate: string | null): CalibrationStatus {
  if (!nextDueDate) return "VALID";
  const target = new Date(`${nextDueDate}T23:59:59`).getTime();
  if (Number.isNaN(target)) return "VALID";
  const days = Math.ceil((target - Date.now()) / 86_400_000);
  if (days < 0) return "OVERDUE";
  if (days <= 30) return "DUE_SOON";
  return "VALID";
}

export function useCalibrationData(hospitalId: string | null, appUser: UserRow | null) {
  const [records, setRecords] = useState<CalibrationWithRefs[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [catalogs, setCatalogs] = useState<MasterCatalogRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!hospitalId || !appUser) {
      setRecords([]);
      setAssets([]);
      setCatalogs([]);
      setVendors([]);
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);

    try {
      const [recordResult, assetResult, catalogResult, departmentResult, userResult, vendorResult] =
        await Promise.all([
          supabase
            .from("calibration_records")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("calibrated_date", { ascending: false }),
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
          supabase
            .from("vendors_agencies")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("vendor_name", { ascending: true }),
        ]);

      for (const result of [
        recordResult,
        assetResult,
        catalogResult,
        departmentResult,
        userResult,
        vendorResult,
      ]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const assetRows = assetResult.data ?? [];
      const assetMap = new Map(assetRows.map((row) => [row.asset_id, row]));
      const catalogMap = new Map((catalogResult.data ?? []).map((row) => [row.catalog_id, row]));
      const departmentMap = new Map(
        (departmentResult.data ?? []).map((row) => [row.department_id, row]),
      );
      const userMap = new Map((userResult.data ?? []).map((row) => [row.user_id, row]));
      const vendorMap = new Map((vendorResult.data ?? []).map((row) => [row.vendor_id, row]));

      const enriched = (recordResult.data ?? [])
        .map((record) => {
          const asset = assetMap.get(record.asset_id) ?? null;
          return {
            ...record,
            asset,
            catalog: asset ? (catalogMap.get(asset.catalog_id) ?? null) : null,
            department: asset ? (departmentMap.get(asset.current_department_id) ?? null) : null,
            agency: record.agency_id ? (vendorMap.get(record.agency_id) ?? null) : null,
            logger: userMap.get(record.logged_by) ?? null,
          };
        })
        .filter((record) => {
          if (
            appUser.role === "DEPT_HOD" ||
            appUser.role === "DEPT_USER" ||
            appUser.role === "TECHNICIAN"
          ) {
            return record.asset?.current_department_id === appUser.department_id;
          }
          return true;
        });

      setRecords(enriched);
      setAssets(assetRows);
      setCatalogs(catalogResult.data ?? []);
      setVendors(vendorResult.data ?? []);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? cause.message : "Could not load calibration records.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [hospitalId, appUser]);

  useEffect(() => {
    void load();
  }, [load]);

  const recordCalibration = useCallback(
    async (input: RecordCalibrationInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (!input.assetId) throw new Error("Select the calibrated asset.");
      if (!input.calibratedDate) throw new Error("Enter the calibration date.");

      const { error: insertError } = await supabase.from("calibration_records").insert({
        hospital_id: hospitalId,
        asset_id: input.assetId,
        agency_id: input.agencyId,
        calibrated_date: input.calibratedDate,
        next_due_date: input.nextDueDate,
        certificate_no: input.certificateNo?.trim() || null,
        certificate_url: input.certificatePath,
        status: calibrationStatusForDate(input.nextDueDate),
        logged_by: appUser.user_id,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, hospitalId, load],
  );

  return {
    records,
    assets,
    catalogs,
    vendors,
    agencies: vendors.filter((row) => row.vendor_type === "CALIBRATION_LAB"),
    loading,
    error,
    refresh: load,
    recordCalibration,
  };
}
