import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type {
  MasterCatalogRow,
  SpareRow,
  SpareTransactionRow,
  UserRow,
} from "@/types/bmamms";

export type SpareTxnWithRefs = SpareTransactionRow & {
  spare: SpareRow | null;
  actor: UserRow | null;
};

export type AddSpareInput = {
  spareCode: string;
  spareName: string;
  compatibleCatalogId: string | null;
  reorderLevel: number;
  unitCost: number | null;
};

/**
 * Stock is only mutated through spare_transactions. The AFTER INSERT trigger
 * updates current_stock, blocks negative issues and writes low-stock alerts.
 */
export function useSparesData(hospitalId: string | null, appUser: UserRow | null) {
  const [spares, setSpares] = useState<SpareRow[]>([]);
  const [transactions, setTransactions] = useState<SpareTxnWithRefs[]>([]);
  const [catalogs, setCatalogs] = useState<MasterCatalogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!hospitalId || !appUser) {
      setSpares([]);
      setTransactions([]);
      setCatalogs([]);
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);

    try {
      const [spareResult, txnResult, catalogResult, userResult] = await Promise.all([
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
          .from("master_equipment_catalog")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("equipment_name", { ascending: true }),
        supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
      ]);

      for (const result of [spareResult, txnResult, catalogResult, userResult]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const spareRows = spareResult.data ?? [];
      const spareMap = new Map(spareRows.map((row) => [row.spare_id, row]));
      const userMap = new Map((userResult.data ?? []).map((row) => [row.user_id, row]));

      setSpares(spareRows);
      setTransactions(
        (txnResult.data ?? []).map((txn) => ({
          ...txn,
          spare: spareMap.get(txn.spare_id) ?? null,
          actor: userMap.get(txn.transacted_by) ?? null,
        })),
      );
      setCatalogs(catalogResult.data ?? []);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? cause.message : "Could not load the spares inventory.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [hospitalId, appUser]);

  useEffect(() => {
    void load();
  }, [load]);

  const addSpare = useCallback(
    async (input: AddSpareInput) => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      const code = input.spareCode.trim().toUpperCase();
      const name = input.spareName.trim();
      if (!code) throw new Error("Enter a unique spare code.");
      if (!name) throw new Error("Enter the spare name.");
      if (!Number.isFinite(input.reorderLevel) || input.reorderLevel < 0) {
        throw new Error("Reorder level must be zero or more.");
      }

      const { error: insertError } = await supabase.from("spares_inventory").insert({
        hospital_id: hospitalId,
        spare_code: code,
        spare_name: name,
        compatible_catalog_id: input.compatibleCatalogId,
        current_stock: 0,
        reorder_level: input.reorderLevel,
        unit_cost: input.unitCost,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [hospitalId, load],
  );

  const recordStockIn = useCallback(
    async (spareId: string, quantity: number, remarks: string | null) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Stock-in quantity must be a whole number above zero.");
      }

      const { error: insertError } = await supabase.from("spare_transactions").insert({
        hospital_id: hospitalId,
        spare_id: spareId,
        txn_type: "STOCK_IN",
        quantity,
        transacted_by: appUser.user_id,
        remarks: remarks?.trim() || null,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, hospitalId, load],
  );

  const recordAdjustment = useCallback(
    async (spareId: string, quantity: number, remarks: string | null) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (!Number.isInteger(quantity) || quantity === 0) {
        throw new Error("Adjustment must be a whole number other than zero (negative to reduce stock).");
      }
      if (!remarks?.trim()) throw new Error("An adjustment needs a reason in remarks.");

      const { error: insertError } = await supabase.from("spare_transactions").insert({
        hospital_id: hospitalId,
        spare_id: spareId,
        txn_type: "ADJUSTMENT",
        quantity,
        transacted_by: appUser.user_id,
        remarks: remarks.trim(),
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, hospitalId, load],
  );

  return {
    spares,
    transactions,
    catalogs,
    loading,
    error,
    refresh: load,
    addSpare,
    recordStockIn,
    recordAdjustment,
  };
}
