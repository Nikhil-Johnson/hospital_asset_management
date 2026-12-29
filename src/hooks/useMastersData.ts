import { assertNumber, limits } from "@/lib/numbers";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase, workspaceId } from "@/lib/supabase";
import type {
  AssetCategory,
  MasterCatalogRow,
  RiskLevel,
  VendorRow,
  VendorType,
} from "@/types/bmamms";

export type CatalogWithStats = MasterCatalogRow & {
  registered_assets: number;
  breakdown_count: number;
};

export type CatalogInput = {
  equipment_name: string;
  generic_name: string | null;
  model_no: string | null;
  manufacturer: string | null;
  asset_category: AssetCategory;
  default_risk_level: RiskLevel;
  expected_lifespan_years: number | null;
};

export type VendorInput = {
  vendor_name: string;
  vendor_type: VendorType;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
};

export function useMastersData(hospitalId: string | null) {
  const [catalogs, setCatalogs] = useState<CatalogWithStats[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!hospitalId) {
      setCatalogs([]);
      setVendors([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const [catalogResult, vendorResult, assetResult] = await Promise.all([
        supabase
          .from("master_equipment_catalog")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("equipment_name", { ascending: true }),
        supabase
          .from("vendors_agencies")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("vendor_name", { ascending: true }),
        supabase
          .from("assets")
          .select("asset_id, catalog_id")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false),
      ]);

      if (catalogResult.error) throw new Error(catalogResult.error.message);
      if (vendorResult.error) throw new Error(vendorResult.error.message);
      if (assetResult.error) throw new Error(assetResult.error.message);

      const assets = assetResult.data ?? [];
      const assetToCatalog = new Map<string, string>();
      for (const asset of assets) assetToCatalog.set(asset.asset_id, asset.catalog_id);

      const ticketCountByCatalog = new Map<string, number>();
      if (assets.length > 0) {
        const ticketResult = await supabase
          .from("breakdown_tickets")
          .select("asset_id")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false);

        if (ticketResult.error) throw new Error(ticketResult.error.message);

        for (const ticket of ticketResult.data ?? []) {
          const catalogId = assetToCatalog.get(ticket.asset_id);
          if (!catalogId) continue;
          ticketCountByCatalog.set(catalogId, (ticketCountByCatalog.get(catalogId) ?? 0) + 1);
        }
      }

      if (requestId !== requestRef.current) return;

      const registeredByCatalog = new Map<string, number>();
      for (const asset of assets) {
        registeredByCatalog.set(asset.catalog_id, (registeredByCatalog.get(asset.catalog_id) ?? 0) + 1);
      }

      setCatalogs(
        (catalogResult.data ?? []).map((row) => ({
          ...row,
          registered_assets: registeredByCatalog.get(row.catalog_id) ?? 0,
          breakdown_count: ticketCountByCatalog.get(row.catalog_id) ?? 0,
        })),
      );
      setVendors(vendorResult.data ?? []);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load master data.");
      return false;
    }
  }, [hospitalId]);

  const loading = useInitialLoad(load);

  const createCatalog = useCallback(
    async (input: CatalogInput) => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      if (input.expected_lifespan_years !== null) assertNumber(input.expected_lifespan_years, limits.lifespan);
      const { error: insertError } = await supabase
        .from("master_equipment_catalog")
        .insert({ ...input, hospital_id: hospitalId });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [hospitalId, load],
  );

  const updateCatalog = useCallback(
    async (catalogId: string, input: CatalogInput) => {
      if (input.expected_lifespan_years !== null) assertNumber(input.expected_lifespan_years, limits.lifespan);
      const { error: updateError } = await supabase
        .from("master_equipment_catalog")
        .update(input)
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("catalog_id", catalogId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const softDeleteCatalog = useCallback(
    async (catalogId: string) => {
      const { error: deleteError } = await supabase.rpc("archive_hospital_record", {
        target_hospital: workspaceId(hospitalId), target_table: "master_equipment_catalog", target_id: catalogId,
      });
      if (deleteError) throw new Error(deleteError.message);
      await load();
    },
    [hospitalId, load],
  );

  const createVendor = useCallback(
    async (input: VendorInput) => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      const { error: insertError } = await supabase
        .from("vendors_agencies")
        .insert({ ...input, hospital_id: hospitalId });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [hospitalId, load],
  );

  const updateVendor = useCallback(
    async (vendorId: string, input: VendorInput) => {
      const { error: updateError } = await supabase
        .from("vendors_agencies")
        .update(input)
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("vendor_id", vendorId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const softDeleteVendor = useCallback(
    async (vendorId: string) => {
      const { error: deleteError } = await supabase.rpc("archive_hospital_record", {
        target_hospital: workspaceId(hospitalId), target_table: "vendors_agencies", target_id: vendorId,
      });
      if (deleteError) throw new Error(deleteError.message);
      await load();
    },
    [hospitalId, load],
  );

  return {
    catalogs,
    vendors,
    loading,
    error,
    refresh: load,
    createCatalog,
    updateCatalog,
    softDeleteCatalog,
    createVendor,
    updateVendor,
    softDeleteVendor,
  };
}
