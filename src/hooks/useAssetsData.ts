import { assertNumber, limits } from "@/lib/numbers";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase, workspaceId } from "@/lib/supabase";
import { DEPARTMENT_SCOPED_ROLES } from "@/lib/constants";
import {
  buildQrPayload, assetPrefix, initialSequence, parseAssetSequence,
  formatAssetCode, hospitalAssetCodes,
  nextPermanentAssetCode,
} from "@/lib/assetCodes";
import type {
  AmcCmcType,
  AssetRow,
  BuildingLocationRow,
  CustomFieldDefinitionRow,
  DepartmentRow,
  IndentRow,
  MasterCatalogRow,
  PurchaseOrderRow,
  RiskLevel,
  UserRow,
  VendorRow,
} from "@/types/bmamms";

export type AssetWithRefs = AssetRow & {
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
  location: BuildingLocationRow | null;
  vendor: VendorRow | null;
  verifier: UserRow | null;
};

export type RegisterAssetInput = {
  catalog_id: string;
  vendor_id: string | null;
  current_department_id: string;
  current_location_id: string | null;
  serial_number: string | null;
  purchase_cost: number | null;
  installation_date: string | null;
  risk_level: RiskLevel;
  calibration_required: boolean;
  calibration_cycle_months: number | null;
  warranty_start_date: string | null;
  warranty_end_date: string | null;
  amc_cmc_type: AmcCmcType;
  amc_cmc_end_date: string | null;
  insurance_policy_no: string | null;
  insurance_expiry_date: string | null;
  custom_attributes: Record<string, string | number | boolean | null>;
  indent_id: string | null;
  po_id: string | null;
};

export type BulkAssetInput = {
  catalog_id: string;
  department_id: string;
  vendor_id: string | null;
  location_id: string | null;
  serial_number: string | null;
  purchase_cost: number | null;
  installation_date: string | null;
  risk_level: RiskLevel;
};

export type IndentOption = IndentRow & { po: PurchaseOrderRow | null };

const PM_FREQUENCY: Record<RiskLevel, number> = { HIGH: 4, MEDIUM: 2, LOW: 1 };

export function useAssetsData(hospitalId: string | null, hospitalCode: string, appUser: UserRow | null) {
  const [assets, setAssets] = useState<AssetWithRefs[]>([]);
  const [catalogs, setCatalogs] = useState<MasterCatalogRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [locations, setLocations] = useState<BuildingLocationRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldDefinitionRow[]>([]);
  const [indentOptions, setIndentOptions] = useState<IndentOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setAssets([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const deptScoped = DEPARTMENT_SCOPED_ROLES.includes(viewerRole);

      let assetQuery = supabase
        .from("assets")
        .select("*")
        .eq("hospital_id", hospitalId)
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (deptScoped) {
        if (!viewerDepartment) {
          throw new Error("Your profile has no department, so no assets can be shown.");
        }
        assetQuery = assetQuery.eq("current_department_id", viewerDepartment);
      }

      const [
        assetResult,
        catalogResult,
        departmentResult,
        locationResult,
        vendorResult,
        fieldResult,
        userResult,
        indentResult,
        poResult,
      ] = await Promise.all([
        assetQuery,
        supabase
          .from("master_equipment_catalog")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("equipment_name", { ascending: true }),
        supabase
          .from("departments")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("dept_name", { ascending: true }),
        supabase
          .from("buildings_locations")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("building_name", { ascending: true }),
        supabase
          .from("vendors_agencies")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("vendor_name", { ascending: true }),
        supabase
          .from("custom_field_definitions")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("field_label", { ascending: true }),
        supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
        supabase
          .from("equipment_indents")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .eq("status", "PO_UPLOADED")
          .order("created_at", { ascending: false }),
        supabase
          .from("purchase_orders")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false),
      ]);

      for (const result of [
        assetResult,
        catalogResult,
        departmentResult,
        locationResult,
        vendorResult,
        fieldResult,
        userResult,
        indentResult,
        poResult,
      ]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const catalogRows = catalogResult.data ?? [];
      const departmentRows = departmentResult.data ?? [];
      const locationRows = locationResult.data ?? [];
      const vendorRows = vendorResult.data ?? [];
      const userRows = userResult.data ?? [];
      const poRows = poResult.data ?? [];

      const catalogMap = new Map(catalogRows.map((row) => [row.catalog_id, row]));
      const departmentMap = new Map(departmentRows.map((row) => [row.department_id, row]));
      const locationMap = new Map(locationRows.map((row) => [row.location_id, row]));
      const vendorMap = new Map(vendorRows.map((row) => [row.vendor_id, row]));
      const userMap = new Map(userRows.map((row) => [row.user_id, row]));
      const poByIndent = new Map(poRows.map((row) => [row.indent_id, row]));

      setAssets(
        (assetResult.data ?? []).map((asset) => ({
          ...asset,
          catalog: catalogMap.get(asset.catalog_id) ?? null,
          department: departmentMap.get(asset.current_department_id) ?? null,
          location: asset.current_location_id ? (locationMap.get(asset.current_location_id) ?? null) : null,
          vendor: asset.vendor_id ? (vendorMap.get(asset.vendor_id) ?? null) : null,
          verifier: asset.verified_by ? (userMap.get(asset.verified_by) ?? null) : null,
        })),
      );
      setCatalogs(catalogRows);
      setDepartments(departmentRows);
      setLocations(locationRows);
      setVendors(vendorRows);
      setCustomFields(fieldResult.data ?? []);
      setIndentOptions(
        (indentResult.data ?? []).map((indent) => ({
          ...indent,
          po: poByIndent.get(indent.indent_id) ?? null,
        })),
      );
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load the asset registry.");
      return false;
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  const markIndentFulfilledIfComplete = useCallback(async (indentId: string | null) => {
    if (!indentId) return;
    const { data: indent, error: indentError } = await supabase
      .from("equipment_indents")
      .select("indent_id, quantity, status")
      .eq("hospital_id", workspaceId(hospitalId))
      .eq("indent_id", indentId)
      .maybeSingle();
    if (indentError || !indent) return;

    const { count, error: countError } = await supabase
      .from("assets")
      .select("*", { count: "exact", head: true })
      .eq("hospital_id", workspaceId(hospitalId))
      .eq("indent_id", indentId)
      .eq("is_deleted", false);

    if (countError || count === null) return;

    if (count >= indent.quantity && indent.status !== "FULFILLED") {
      await supabase.from("equipment_indents").update({ status: "FULFILLED" }).eq("hospital_id", workspaceId(hospitalId)).eq("indent_id", indentId);
    }
  }, [hospitalId]);

  const registerAsset = useCallback(
    async (input: RegisterAssetInput): Promise<AssetRow> => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");

      if (input.purchase_cost !== null) assertNumber(input.purchase_cost, limits.purchase);
      if (input.calibration_required && ![6, 12].includes(input.calibration_cycle_months ?? 0)) {
        throw new Error("Calibration cycle must be 6 or 12 months.");
      }
      const department = departments.find((row) => row.department_id === input.current_department_id);
      const catalog = catalogs.find((row) => row.catalog_id === input.catalog_id);
      if (!department) throw new Error("Select a custodian department.");
      if (!catalog) throw new Error("Select a catalogue item.");

      const prefix = assetPrefix(hospitalCode, department.dept_code);
      let code = await nextPermanentAssetCode(hospitalId, hospitalCode, department.dept_code);
      for (let attempt = 0; ; attempt++) {
        const { data, error: insertError } = await supabase
          .from("assets")
          .insert({
            hospital_id: hospitalId,
            permanent_asset_code: code,
            qr_code_payload: buildQrPayload(hospitalCode, code),
            catalog_id: input.catalog_id,
            indent_id: input.indent_id,
            po_id: input.po_id,
            vendor_id: input.vendor_id,
            current_department_id: input.current_department_id,
            current_location_id: input.current_location_id,
            asset_category: catalog.asset_category,
            serial_number: input.serial_number,
            purchase_cost: input.purchase_cost,
            installation_date: input.installation_date,
            risk_level: input.risk_level,
            pm_frequency_per_month: PM_FREQUENCY[input.risk_level],
            calibration_required: input.calibration_required,
            calibration_cycle_months: input.calibration_required ? input.calibration_cycle_months : null,
            warranty_start_date: input.warranty_start_date,
            warranty_end_date: input.warranty_end_date,
            amc_cmc_type: input.amc_cmc_type,
            amc_cmc_end_date: input.amc_cmc_type === "NONE" ? null : input.amc_cmc_end_date,
            insurance_policy_no: input.insurance_policy_no,
            insurance_expiry_date: input.insurance_expiry_date,
            custom_attributes: input.custom_attributes,
            operational_status: "ACTIVE",
            is_verified: false,
          })
          .select("*")
          .single();

        if (!insertError && data) {
          await markIndentFulfilledIfComplete(input.indent_id);
          await load();
          return data;
        }

        if (insertError?.code !== "23505" || attempt >= 4) {
          throw new Error(insertError?.message ?? "Could not register the asset.");
        }
        // Archived codes still occupy their unique key but are hidden by RLS.
        code = formatAssetCode(prefix, parseAssetSequence(code, prefix)! + 1);
      }
    },
    [appUser, catalogs, departments, hospitalCode, hospitalId, load, markIndentFulfilledIfComplete],
  );

  const bulkRegister = useCallback(
    async (rows: BulkAssetInput[]): Promise<number> => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (rows.length === 0) throw new Error("There are no valid rows to import.");

      for (const row of rows) {
        if (row.purchase_cost !== null) assertNumber(row.purchase_cost, { ...limits.purchase, min: 0 });
      }
      const codeRows = await hospitalAssetCodes(hospitalId);

      const highestByPrefix = new Map<string, number>();
      for (const department of departments) {
        const prefix = assetPrefix(hospitalCode, department.dept_code);
        let highest = initialSequence(hospitalCode) - 1;
        for (const row of codeRows ?? []) {
          highest = Math.max(highest, parseAssetSequence(row.permanent_asset_code, prefix) ?? 0);
        }
        highestByPrefix.set(prefix, highest);
      }

      const makeBatch = () => rows.map((row) => {
        const department = departments.find((entry) => entry.department_id === row.department_id);
        const catalog = catalogs.find((entry) => entry.catalog_id === row.catalog_id);
        if (!department || !catalog) throw new Error("A row references a catalogue item or department that no longer exists.");

        const prefix = assetPrefix(hospitalCode, department.dept_code);
        const next = (highestByPrefix.get(prefix) ?? initialSequence(hospitalCode) - 1) + 1;
        highestByPrefix.set(prefix, next);
        const code = formatAssetCode(prefix, next);

        return {
          hospital_id: hospitalId,
          permanent_asset_code: code,
          qr_code_payload: buildQrPayload(hospitalCode, code),
          catalog_id: row.catalog_id,
          vendor_id: row.vendor_id,
          current_department_id: row.department_id,
          current_location_id: row.location_id,
          asset_category: catalog.asset_category,
          serial_number: row.serial_number,
          purchase_cost: row.purchase_cost,
          installation_date: row.installation_date,
          risk_level: row.risk_level,
          pm_frequency_per_month: PM_FREQUENCY[row.risk_level],
          calibration_required: false,
          operational_status: "ACTIVE" as const,
          is_verified: false,
        };
      });

      // A conflicting insert rolls the entire batch back. Use fresh numbers and
      // matching QR payloads on retry, including when another operator imported.
      for (let attempt = 0; ; attempt++) {
        const { error } = await supabase.from("assets").insert(makeBatch());
        if (!error) break;
        if (error.code !== "23505" || attempt >= 4) throw new Error(error.message);
      }
      await load();
      return rows.length;
    },
    [appUser, catalogs, departments, hospitalCode, hospitalId, load],
  );

  const verifyAsset = useCallback(
    async (assetId: string) => {
      if (!appUser) throw new Error("No signed-in user context is available.");
      const { error: updateError } = await supabase
        .from("assets")
        .update({ is_verified: true, verified_by: appUser.user_id })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("asset_id", assetId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, appUser, load],
  );

  const softDeleteAsset = useCallback(
    async (assetId: string) => {
      const { error: updateError } = await supabase.rpc("archive_hospital_record", {
        target_hospital: workspaceId(hospitalId), target_table: "assets", target_id: assetId,
      });
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  return {
    assets,
    catalogs,
    departments,
    locations,
    vendors,
    customFields,
    indentOptions,
    loading,
    error,
    refresh: load,
    registerAsset,
    bulkRegister,
    verifyAsset,
    softDeleteAsset,
  };
}
