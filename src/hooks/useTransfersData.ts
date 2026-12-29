import { assertNumber, limits } from "@/lib/numbers";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase, workspaceId } from "@/lib/supabase";
import type {
  AssetRow,
  AssetTransferRow,
  BuildingLocationRow,
  DecommissioningRow,
  DepartmentRow,
  MasterCatalogRow,
  UserRow,
} from "@/types/bmamms";

export type TransferWithRefs = AssetTransferRow & {
  asset: AssetRow | null;
  catalog: MasterCatalogRow | null;
  from_department: DepartmentRow | null;
  to_department: DepartmentRow | null;
  from_location: BuildingLocationRow | null;
  to_location: BuildingLocationRow | null;
  initiator: UserRow | null;
  from_hod: UserRow | null;
  to_hod: UserRow | null;
};

export type DecommissionWithRefs = DecommissioningRow & {
  asset: AssetRow | null;
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
  initiator: UserRow | null;
  approver: UserRow | null;
};

export type InitiateTransferInput = {
  assetId: string;
  toDepartmentId: string;
  toLocationId: string | null;
  reason: string | null;
  effectiveDate: string;
};

export type DisposeInput = {
  method: string;
  date: string;
  scrapValue: number | null;
};

export function useTransfersData(hospitalId: string | null, appUser: UserRow | null) {
  const [transfers, setTransfers] = useState<TransferWithRefs[]>([]);
  const [decommissions, setDecommissions] = useState<DecommissionWithRefs[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [catalogs, setCatalogs] = useState<MasterCatalogRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [locations, setLocations] = useState<BuildingLocationRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setTransfers([]);
      setDecommissions([]);
      setAssets([]);
      setCatalogs([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const [
        transferResult,
        decommissionResult,
        assetResult,
        catalogResult,
        departmentResult,
        locationResult,
        userResult,
      ] = await Promise.all([
        supabase
          .from("asset_transfers")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("created_at", { ascending: false }),
        supabase
          .from("decommissioning_records")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("created_at", { ascending: false }),
        supabase.from("assets").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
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
        supabase
          .from("buildings_locations")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("building_name", { ascending: true }),
        supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
      ]);

      for (const result of [
        transferResult,
        decommissionResult,
        assetResult,
        catalogResult,
        departmentResult,
        locationResult,
        userResult,
      ]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const assetRows = assetResult.data ?? [];
      const departmentRows = departmentResult.data ?? [];
      const locationRows = locationResult.data ?? [];
      const userRows = userResult.data ?? [];

      const assetMap = new Map(assetRows.map((row) => [row.asset_id, row]));
      const catalogMap = new Map((catalogResult.data ?? []).map((row) => [row.catalog_id, row]));
      const departmentMap = new Map(departmentRows.map((row) => [row.department_id, row]));
      const locationMap = new Map(locationRows.map((row) => [row.location_id, row]));
      const userMap = new Map(userRows.map((row) => [row.user_id, row]));

      const deptScoped = viewerRole === "DEPT_HOD";

      const enrichedTransfers = (transferResult.data ?? [])
        .map((transfer) => {
          const asset = assetMap.get(transfer.asset_id) ?? null;
          return {
            ...transfer,
            asset,
            catalog: asset ? (catalogMap.get(asset.catalog_id) ?? null) : null,
            from_department: departmentMap.get(transfer.from_department_id) ?? null,
            to_department: departmentMap.get(transfer.to_department_id) ?? null,
            from_location: transfer.from_location_id
              ? (locationMap.get(transfer.from_location_id) ?? null)
              : null,
            to_location: transfer.to_location_id
              ? (locationMap.get(transfer.to_location_id) ?? null)
              : null,
            initiator: userMap.get(transfer.initiated_by) ?? null,
            from_hod: transfer.from_hod_ack_by
              ? (userMap.get(transfer.from_hod_ack_by) ?? null)
              : null,
            to_hod: transfer.to_hod_ack_by ? (userMap.get(transfer.to_hod_ack_by) ?? null) : null,
          };
        })
        .filter((transfer) => {
          if (!deptScoped) return true;
          return (
            transfer.from_department_id === viewerDepartment ||
            transfer.to_department_id === viewerDepartment
          );
        });

      const enrichedDecommissions = (decommissionResult.data ?? [])
        .map((record) => {
          const asset = assetMap.get(record.asset_id) ?? null;
          return {
            ...record,
            asset,
            catalog: asset ? (catalogMap.get(asset.catalog_id) ?? null) : null,
            department: asset ? (departmentMap.get(asset.current_department_id) ?? null) : null,
            initiator: userMap.get(record.initiated_by) ?? null,
            approver: record.approved_by ? (userMap.get(record.approved_by) ?? null) : null,
          };
        })
        .filter((record) => {
          if (!deptScoped) return true;
          return record.asset?.current_department_id === viewerDepartment;
        });

      setTransfers(enrichedTransfers);
      setDecommissions(enrichedDecommissions);
      setAssets(assetRows);
      setCatalogs(catalogResult.data ?? []);
      setDepartments(departmentRows);
      setLocations(locationRows);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load transfers.");
      return false;
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  const initiateTransfer = useCallback(
    async (input: InitiateTransferInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      const asset = assets.find((row) => row.asset_id === input.assetId);
      if (!asset) throw new Error("Select the asset being transferred.");
      if (!input.toDepartmentId) throw new Error("Select the receiving department.");
      if (input.toDepartmentId === asset.current_department_id) {
        throw new Error("The receiving department must differ from the current department.");
      }

      const { error: insertError } = await supabase.from("asset_transfers").insert({
        hospital_id: hospitalId,
        asset_id: asset.asset_id,
        from_department_id: asset.current_department_id,
        to_department_id: input.toDepartmentId,
        from_location_id: asset.current_location_id,
        to_location_id: input.toLocationId,
        initiated_by: appUser.user_id,
        transfer_status: "PENDING_HANDOVER",
        transfer_reason: input.reason?.trim() || null,
        effective_from: new Date(`${input.effectiveDate}T00:00:00`).toISOString(),
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, assets, hospitalId, load],
  );

  const acknowledgeHandover = useCallback(
    async (transfer: AssetTransferRow) => {
      if (!appUser) throw new Error("No signed-in user context is available.");
      if (appUser.role === "DEPT_HOD" && transfer.from_department_id !== appUser.department_id) {
        throw new Error("Only the outgoing Department HOD can acknowledge this handover.");
      }

      const { error: updateError } = await supabase
        .from("asset_transfers")
        .update({
          transfer_status: "PENDING_RECEIPT",
          from_hod_ack_by: appUser.user_id,
          from_hod_ack_at: new Date().toISOString(),
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("transfer_id", transfer.transfer_id);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, appUser, load],
  );

  const completeTransfer = useCallback(
    async (transfer: AssetTransferRow) => {
      if (!appUser) throw new Error("No signed-in user context is available.");
      if (
        appUser.role === "DEPT_HOD" &&
        transfer.to_department_id !== appUser.department_id
      ) {
        throw new Error("Only the receiving Department HOD can confirm receipt.");
      }

      const { error: updateError } = await supabase
        .from("asset_transfers")
        .update({
          transfer_status: "COMPLETED",
          to_hod_ack_by: appUser.user_id,
          to_hod_ack_at: new Date().toISOString(),
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("transfer_id", transfer.transfer_id);
      if (updateError) throw new Error(updateError.message);

      // permanent_asset_code is immutable — only custody and location move.
      const { error: assetError } = await supabase
        .from("assets")
        .update({
          current_department_id: transfer.to_department_id,
          current_location_id: transfer.to_location_id,
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("asset_id", transfer.asset_id);
      if (assetError) throw new Error(assetError.message);

      await load();
    },
    [hospitalId, appUser, load],
  );

  const initiateDecommission = useCallback(
    async (assetId: string, technicalRemarks: string, documentPath: string | null) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      const asset = assets.find((row) => row.asset_id === assetId);
      if (!asset) throw new Error("Select the asset being condemned.");
      const remarks = technicalRemarks.trim();
      if (remarks.length < 5) throw new Error("Describe the technical reason in at least 5 characters.");

      const { error: insertError } = await supabase.from("decommissioning_records").insert({
        hospital_id: hospitalId,
        asset_id: asset.asset_id,
        initiated_by: appUser.user_id,
        reason: `${asset.permanent_asset_code}: ${remarks}`,
        condemnation_doc_url: documentPath,
        status: "PENDING_APPROVAL",
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, assets, hospitalId, load],
  );

  const approveDecommission = useCallback(
    async (record: DecommissioningRow) => {
      if (!appUser) throw new Error("No signed-in user context is available.");
      const { error: updateError } = await supabase
        .from("decommissioning_records")
        .update({
          status: "CONDEMNED",
          approved_by: appUser.user_id,
          approved_at: new Date().toISOString(),
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("decommission_id", record.decommission_id);
      if (updateError) throw new Error(updateError.message);

      const { error: assetError } = await supabase
        .from("assets")
        .update({ operational_status: "CONDEMNED" })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("asset_id", record.asset_id);
      if (assetError) throw new Error(assetError.message);

      await load();
    },
    [hospitalId, appUser, load],
  );

  const disposeAsset = useCallback(
    async (record: DecommissioningRow, input: DisposeInput) => {
      if (!input.method.trim()) throw new Error("Enter the disposal method (e.g. e-waste auction).");
      if (!input.date) throw new Error("Enter the disposal date.");
      if (input.scrapValue !== null) assertNumber(input.scrapValue, limits.salvage);

      const { error: updateError } = await supabase
        .from("decommissioning_records")
        .update({
          status: "DISPOSED",
          disposal_method: input.method.trim(),
          disposal_date: input.date,
          scrap_value: input.scrapValue,
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("decommission_id", record.decommission_id);
      if (updateError) throw new Error(updateError.message);

      const { error: assetError } = await supabase
        .from("assets")
        .update({ operational_status: "DISPOSED" })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("asset_id", record.asset_id);
      if (assetError) throw new Error(assetError.message);

      await load();
    },
    [hospitalId, load],
  );

  return {
    transfers,
    decommissions,
    assets,
    catalogs,
    departments,
    locations,
    loading,
    error,
    refresh: load,
    initiateTransfer,
    acknowledgeHandover,
    completeTransfer,
    initiateDecommission,
    approveDecommission,
    disposeAsset,
  };
}
