import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import { INDENT_LABELS, TICKET_STATUS_LABELS } from "@/lib/display";
import { formatRelativeTime } from "@/lib/format";

type AttentionRow = {
  id: string;
  equipment: string;
  equipmentMeta: string;
  department: string;
  request: "Service call" | "Indent";
  status: string;
  statusColor: string;
  rank: number;
  updatedAt: string;
  href: string;
};

const PRIORITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, NORMAL: 3 };

const TICKET_STATUS_COLORS: Record<string, string> = {
  OPEN: "#B45309",
  ASSIGNED: "#115E59",
  IN_PROGRESS: "#115E59",
  EXTERNAL_SERVICE: "#78716C",
};

function summarize(value: string | null | undefined, fallback: string, max = 58): string {
  const text = (value ?? "").trim();
  if (!text) return fallback;
  return text.length > max ? `${text.slice(0, max - 1)}...` : text;
}

/**
 * Live, read-only "needs attention" queue: open breakdown calls plus indents
 * waiting on HOD or Principal approval, already scoped by the dashboard hook.
 */
export function NeedsAttention({
  data,
  departmentNames,
  loading,
  viewAllHref,
}: {
  data: DashboardOverviewData;
  departmentNames: Map<string, string>;
  loading: boolean;
  viewAllHref: string;
}) {
  const assetById = new Map(data.assets.map((asset) => [asset.asset_id, asset]));
  const departmentName = (id: string | null) =>
    id ? (departmentNames.get(id) ?? "Unassigned") : "Unassigned";

  const ticketRows: AttentionRow[] = data.tickets
    .filter((ticket) => ticket.status !== "RESOLVED" && ticket.status !== "CLOSED")
    .map((ticket) => {
      const asset = assetById.get(ticket.asset_id);
      return {
        id: ticket.ticket_id,
        equipment: asset?.permanent_asset_code ?? "Unlinked asset",
        equipmentMeta: summarize(ticket.fault_description, ticket.ticket_no),
        department: departmentName(ticket.department_id),
        request: "Service call" as const,
        status: TICKET_STATUS_LABELS[ticket.status],
        statusColor: TICKET_STATUS_COLORS[ticket.status] ?? "#78716C",
        rank: PRIORITY_RANK[ticket.priority] ?? 3,
        updatedAt: ticket.updated_at,
        href: `/tickets?ticket=${ticket.ticket_id}`,
      };
    });

  const indentRows: AttentionRow[] = data.indents
    .filter((indent) => indent.status === "PENDING_HOD" || indent.status === "PENDING_PRINCIPAL")
    .map((indent) => ({
      id: indent.indent_id,
      equipment: summarize(indent.justification, "Indent request"),
      equipmentMeta: indent.indent_no,
      department: departmentName(indent.department_id),
      request: "Indent" as const,
      status: INDENT_LABELS[indent.status],
      statusColor: "#B45309",
      rank: 2,
      updatedAt: indent.updated_at,
      href: "/procurement",
    }));

  const rows = [...ticketRows, ...indentRows]
    .sort((a, b) => a.rank - b.rank || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  return (
    <section aria-labelledby="needs-attention-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
        <h2 id="needs-attention-heading" className="font-serif text-lg font-semibold tracking-tight text-stone-900">
          Needs attention
        </h2>
        <Link
          to={viewAllHref}
          className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 transition-colors hover:text-[#115E59]"
        >
          View all
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2 border-t border-stone-200 py-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="h-9 animate-pulse bg-stone-200/50" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="border-t border-stone-200 py-6 text-sm text-stone-500">
          Nothing needs attention in your scope right now.
        </p>
      ) : (
        <div className="overflow-x-auto border-t border-stone-200">
          <table className="w-full min-w-[46rem] border-collapse text-left">
            <thead>
              <tr className="text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-500">
                <th scope="col" className="py-2.5 pr-4 font-semibold">Equipment</th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">Department</th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">Request</th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">Status</th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">Updated</th>
                <th scope="col" className="py-2.5 text-right font-semibold">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.request}-${row.id}`} className="border-t border-stone-200/70 align-top">
                  <td className="py-3 pr-4">
                    <p className="text-sm font-medium text-stone-900">{row.equipment}</p>
                    <p className="mt-0.5 max-w-[22rem] truncate text-xs text-stone-500" title={row.equipmentMeta}>
                      {row.equipmentMeta}
                    </p>
                  </td>
                  <td className="py-3 pr-4 text-sm text-stone-700">{row.department}</td>
                  <td className="py-3 pr-4 text-sm text-stone-700">{row.request}</td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-baseline gap-1.5 text-sm text-stone-700">
                      <span
                        className="size-1.5 shrink-0 translate-y-[-1px] rounded-full"
                        style={{ backgroundColor: row.statusColor }}
                        aria-hidden="true"
                      />
                      {row.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-stone-500">{formatRelativeTime(row.updatedAt)}</td>
                  <td className="py-3 text-right">
                    <Link
                      to={row.href}
                      aria-label={`Open ${row.request.toLowerCase()} ${row.equipment}`}
                      className="inline-flex items-center justify-center rounded p-1 text-stone-400 transition-colors hover:text-[#115E59]"
                    >
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
