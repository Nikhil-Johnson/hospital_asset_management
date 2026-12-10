import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Filter, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import {
  EMPTY_AUDIT_FILTERS,
  useAuditLogs,
  type AuditLogFilters,
} from "@/hooks/useAuditLogs";
import { changedFieldCount } from "@/lib/audit";
import { formatDateTime } from "@/lib/format";
import { AuditLogDetail } from "@/pages/settings/AuditDiff";
import type { AuditAction, AuditLogRow, UserRow } from "@/types/bmamms";

const PAGE_SIZE = 25;

const ENTITY_TABLES = [
  "assets",
  "equipment_indents",
  "breakdown_tickets",
  "asset_transfers",
  "decommissioning_records",
] as const;

const ACTIONS: AuditAction[] = [
  "CREATE",
  "UPDATE",
  "STATUS_CHANGE",
  "APPROVE",
  "REJECT",
  "TRANSFER",
  "SOFT_DELETE",
];

const ACTION_TONES: Record<AuditAction, "neutral" | "clinical" | "info" | "warning" | "success" | "danger"> = {
  CREATE: "clinical",
  UPDATE: "info",
  STATUS_CHANGE: "warning",
  APPROVE: "success",
  REJECT: "danger",
  TRANSFER: "info",
  SOFT_DELETE: "danger",
};

function label(value: string): string {
  return value
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (char) => char.toUpperCase());
}

export function AuditLogsTab({
  hospitalId,
  users,
}: {
  hospitalId: string | null;
  users: UserRow[];
}) {
  const [filters, setFilters] = useState<AuditLogFilters>({ ...EMPTY_AUDIT_FILTERS });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLogRow | null>(null);
  const { logs, total, loading, error, refresh } = useAuditLogs(hospitalId, filters, page, PAGE_SIZE);

  const userMap = useMemo(() => new Map(users.map((user) => [user.user_id, user])), [users]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeFilters = Boolean(filters.entityTable || filters.action || filters.from || filters.to);

  function patchFilters(patch: Partial<AuditLogFilters>) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Filter the audit trail"
          description="audit_logs is append-only: rows are written by SECURITY DEFINER triggers and can never be edited or deleted from the client."
          action={
            <div className="flex items-center gap-2">
              <Badge tone="neutral">{total.toLocaleString()} events</Badge>
              {activeFilters ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFilters({ ...EMPTY_AUDIT_FILTERS });
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                loading={loading}
                icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                onClick={() => void refresh()}
              >
                Refresh
              </Button>
            </div>
          }
        />
        <CardBody>
          <FormGrid columns={3}>
            <Field label="Entity table" htmlFor="audit-entity">
              <select
                id="audit-entity"
                value={filters.entityTable}
                onChange={(event) => patchFilters({ entityTable: event.target.value })}
                className={selectClass}
              >
                <option value="">All audited tables</option>
                {ENTITY_TABLES.map((table) => (
                  <option key={table} value={table}>
                    {table}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Action" htmlFor="audit-action">
              <select
                id="audit-action"
                value={filters.action}
                onChange={(event) => patchFilters({ action: event.target.value as AuditAction | "" })}
                className={selectClass}
              >
                <option value="">All actions</option>
                {ACTIONS.map((action) => (
                  <option key={action} value={action}>
                    {label(action)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From" htmlFor="audit-from">
                <input
                  id="audit-from"
                  type="date"
                  value={filters.from}
                  onChange={(event) => patchFilters({ from: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="To" htmlFor="audit-to">
                <input
                  id="audit-to"
                  type="date"
                  value={filters.to}
                  onChange={(event) => patchFilters({ to: event.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
          </FormGrid>
        </CardBody>
      </Card>

      {error ? <Banner tone="danger" title="Audit trail unavailable">{error}</Banner> : null}

      <Card>
        <CardHeader
          title="Audit events"
          description={`Newest first · page ${page} of ${pageCount} · ${PAGE_SIZE} rows per page`}
          action={
            <Badge tone="clinical">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Append-only
            </Badge>
          }
        />
        <CardBody>
          {logs.length === 0 ? (
            <EmptyState
              icon={Filter}
              title={loading ? "Reading the audit trail…" : "No audit events match these filters"}
              description={
                loading
                  ? "Fetching the newest events for this hospital."
                  : "Widen the date range or clear the entity/action filters."
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">When</th>
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">Entity</th>
                    <th className="px-3 py-2.5">Actor</th>
                    <th className="px-3 py-2.5 text-right">Changed fields</th>
                    <th className="px-3 py-2.5 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => {
                    const actor = log.actor_user_id ? userMap.get(log.actor_user_id) : null;
                    const changed = changedFieldCount(log.old_values, log.new_values);
                    return (
                      <tr key={log.audit_id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-slate-600">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={ACTION_TONES[log.action_type]}>{label(log.action_type)}</Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-[11px] font-semibold text-slate-700">{log.entity_table}</p>
                          <p className="font-mono text-[10px] text-slate-400">{log.entity_id.slice(0, 8)}…</p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-700">
                          {actor ? actor.full_name : "System / SQL console"}
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-slate-700">{changed}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Eye className="size-3" aria-hidden="true" />}
                              onClick={() => setSelected(log)}
                            >
                              Inspect
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">
              Showing {logs.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
              {(page - 1) * PAGE_SIZE + logs.length} of {total.toLocaleString()}
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1 || loading}
                icon={<ChevronLeft className="size-3.5" aria-hidden="true" />}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= pageCount || loading}
                onClick={() => setPage((prev) => Math.min(pageCount, prev + 1))}
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {selected ? (
        <AuditLogDetail
          log={selected}
          actor={selected.actor_user_id ? (userMap.get(selected.actor_user_id) ?? null) : null}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  );
}
