import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { diffJson, formatJsonValue, type DiffField } from "@/lib/audit";
import { formatDateTime } from "@/lib/format";
import type { AuditLogRow, UserRow } from "@/types/bmamms";

function DiffValue({ value }: { value: DiffField["before"] }) {
  return (
    <code className="block max-w-full whitespace-pre-wrap break-words rounded bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
      {formatJsonValue(value)}
    </code>
  );
}

function DiffTable({ fields }: { fields: DiffField[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Field</th>
            <th className="px-3 py-2">Before</th>
            <th className="px-3 py-2">After</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {fields.map((field) => (
            <tr key={field.key} className={field.changed ? "bg-amber-50/60" : ""}>
              <td className="px-3 py-2 align-top font-mono text-[11px] font-semibold text-slate-700">
                {field.key}
              </td>
              <td className="px-3 py-2 align-top">
                <DiffValue value={field.before} />
              </td>
              <td className="px-3 py-2 align-top">
                <DiffValue value={field.after} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AuditLogDetail({
  log,
  actor,
  onClose,
}: {
  log: AuditLogRow;
  actor: Pick<UserRow, "full_name"> | null;
  onClose: () => void;
}) {
  const fields = diffJson(log.old_values, log.new_values);
  const changed = fields.filter((field) => field.changed);
  const unchanged = fields.filter((field) => !field.changed);

  return (
    <Modal
      open
      onClose={onClose}
      title="Audit event"
      description={`${log.entity_table} · ${log.entity_id}`}
      size="2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={log.action_type === "SOFT_DELETE" || log.action_type === "REJECT" ? "danger" : "clinical"}>
            {log.action_type.replace(/_/g, " ")}
          </Badge>
          <Badge tone="neutral">{log.entity_table}</Badge>
          <Badge tone="info">{changed.length} changed</Badge>
          <span className="text-xs text-slate-500">{formatDateTime(log.created_at)}</span>
        </div>

        <dl className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Actor</dt>
            <dd className="mt-0.5 text-slate-700">{actor?.full_name ?? "System / SQL console"}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Entity id</dt>
            <dd className="mt-0.5 break-all font-mono text-[11px] text-slate-700">{log.entity_id}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Audit id</dt>
            <dd className="mt-0.5 break-all font-mono text-[11px] text-slate-700">{log.audit_id}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Recorded</dt>
            <dd className="mt-0.5 text-slate-700">{formatDateTime(log.created_at)}</dd>
          </div>
        </dl>

        {changed.length > 0 ? (
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-800">
              Changed fields ({changed.length})
            </h3>
            <DiffTable fields={changed} />
          </section>
        ) : (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            No field-level differences were captured for this event (typical for a CREATE snapshot or a
            status-only change).
          </p>
        )}

        {unchanged.length > 0 ? (
          <details className="rounded-lg border border-slate-200">
            <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-600">
              Show {unchanged.length} unchanged field{unchanged.length === 1 ? "" : "s"}
            </summary>
            <div className="border-t border-slate-100 p-3">
              <DiffTable fields={unchanged} />
            </div>
          </details>
        ) : null}

        <details className="rounded-lg border border-slate-200">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-600">
            Raw JSON snapshots
          </summary>
          <div className="grid gap-3 border-t border-slate-100 p-3 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">old_values</p>
              <pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
                {JSON.stringify(log.old_values, null, 2)}
              </pre>
            </div>
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">new_values</p>
              <pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
                {JSON.stringify(log.new_values, null, 2)}
              </pre>
            </div>
          </div>
        </details>
      </div>
    </Modal>
  );
}
