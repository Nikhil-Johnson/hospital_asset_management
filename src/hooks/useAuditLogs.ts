import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { AuditAction, AuditLogRow } from "@/types/bmamms";

export type AuditLogFilters = {
  entityTable: string;
  action: AuditAction | "";
  from: string;
  to: string;
};

export const EMPTY_AUDIT_FILTERS: AuditLogFilters = {
  entityTable: "",
  action: "",
  from: "",
  to: "",
};

/** Paginated, filterable read of the append-only audit_logs table. */
export function useAuditLogs(
  hospitalId: string | null,
  filters: AuditLogFilters,
  page: number,
  pageSize: number,
) {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { entityTable, action, from, to } = filters;

  const load = useCallback(async () => {
    if (!hospitalId) {
      setLogs([]);
      setTotal(0);
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);

    try {
      let query = supabase
        .from("audit_logs")
        .select("*", { count: "exact" })
        .eq("hospital_id", hospitalId);

      if (entityTable) query = query.eq("entity_table", entityTable);
      if (action) query = query.eq("action_type", action);
      if (from) query = query.gte("created_at", `${from}T00:00:00.000`);
      if (to) query = query.lte("created_at", `${to}T23:59:59.999`);

      const offset = (page - 1) * pageSize;
      const { data, count, error: queryError } = await query
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (queryError) throw new Error(queryError.message);
      if (requestId !== requestRef.current) return;

      setLogs(data ?? []);
      setTotal(count ?? 0);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? cause.message : "Could not read the audit trail.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [action, entityTable, from, hospitalId, page, pageSize, to]);

  useEffect(() => {
    void load();
  }, [load]);

  return { logs, total, loading, error, refresh: load };
}
