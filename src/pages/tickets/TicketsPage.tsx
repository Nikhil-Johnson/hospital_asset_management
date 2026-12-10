import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Plus, RefreshCw, Search, Wrench } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTicketsData } from "@/hooks/useTicketsData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, inputClass, selectClass } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { CREATE_SERVICE_CALL_ROLES, ROLE_LABELS } from "@/config/navigation";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_TONES,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_TONES,
} from "@/lib/display";
import { formatDateTime } from "@/lib/format";
import { CreateServiceCallModal } from "@/pages/tickets/CreateServiceCallModal";
import { TicketDetailModal } from "@/pages/tickets/TicketDetailModal";
import type { TicketPriority, TicketStatus } from "@/types/bmamms";

const STATUS_FILTERS: TicketStatus[] = [
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "EXTERNAL_SERVICE",
  "RESOLVED",
  "CLOSED",
];
const PRIORITY_FILTERS: TicketPriority[] = ["CRITICAL", "HIGH", "NORMAL"];
const OPEN_STATUSES: TicketStatus[] = ["OPEN", "ASSIGNED", "IN_PROGRESS", "EXTERNAL_SERVICE"];

export function TicketsPage() {
  const { appUser, role, hospitalId } = useAuth();
  const data = useTicketsData(hospitalId, appUser);
  const [searchParams, setSearchParams] = useSearchParams();

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TicketStatus | "ALL">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | "ALL">("ALL");
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const newParam = searchParams.get("new");
  const ticketParam = searchParams.get("ticket");
  const canCreate = role ? CREATE_SERVICE_CALL_ROLES.includes(role) : false;

  useEffect(() => {
    if (newParam === "1" && canCreate) setCreateOpen(true);
  }, [canCreate, newParam]);

  useEffect(() => {
    if (ticketParam) setSelectedTicketId(ticketParam);
  }, [ticketParam]);

  const selectedTicket = useMemo(
    () => data.tickets.find((ticket) => ticket.ticket_id === selectedTicketId) ?? null,
    [data.tickets, selectedTicketId],
  );

  function clearParam(key: string) {
    if (!searchParams.has(key)) return;
    const next = new URLSearchParams(searchParams);
    next.delete(key);
    setSearchParams(next, { replace: true });
  }

  function closeCreate() {
    setCreateOpen(false);
    clearParam("new");
  }

  function closeDetail() {
    setSelectedTicketId(null);
    clearParam("ticket");
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.tickets.filter((ticket) => {
      if (statusFilter !== "ALL" && ticket.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && ticket.priority !== priorityFilter) return false;
      if (!term) return true;
      return [
        ticket.ticket_no,
        ticket.asset?.permanent_asset_code,
        ticket.catalog?.equipment_name,
        ticket.department?.dept_name,
        ticket.reporter?.full_name,
        ticket.assignee?.full_name,
        ticket.fault_description,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [data.tickets, priorityFilter, search, statusFilter]);

  const stats = useMemo(() => {
    const open = data.tickets.filter((ticket) => OPEN_STATUSES.includes(ticket.status));
    return {
      open: open.length,
      critical: open.filter((ticket) => ticket.priority === "CRITICAL").length,
      active: data.tickets.filter((ticket) => ticket.status === "ASSIGNED" || ticket.status === "IN_PROGRESS")
        .length,
      resolved: data.tickets.filter((ticket) => ticket.status === "RESOLVED" || ticket.status === "CLOSED")
        .length,
    };
  }, [data.tickets]);

  const selectableAssets = useMemo(() => {
    if (!appUser) return [];
    if (role === "DEPT_HOD" || role === "DEPT_USER" || role === "TECHNICIAN") {
      return data.assets.filter((asset) => asset.current_department_id === appUser.department_id);
    }
    return data.assets;
  }, [appUser, data.assets, role]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Breakdown Service Calls</h1>
            <Badge tone="clinical">Stage 4</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Corrective maintenance lifecycle with assignment, timestamped vendor notes, spare issues, gate passes and
            downtime capture.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void data.refresh()}
            disabled={data.loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          {canCreate ? (
            <Button size="sm" icon={<Plus className="size-3.5" aria-hidden="true" />} onClick={() => setCreateOpen(true)}>
              Create service call
            </Button>
          ) : null}
        </div>
      </header>

      {data.error ? (
        <Banner tone="danger" title="Service calls could not be loaded">
          {data.error}
        </Banner>
      ) : null}
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Open calls" value={stats.open} hint="OPEN → EXTERNAL_SERVICE" />
        <SummaryTile label="Critical" value={stats.critical} hint="Open critical priority" tone="danger" />
        <SummaryTile label="In progress" value={stats.active} hint="Assigned or being worked" tone="warning" />
        <SummaryTile label="Resolved" value={stats.resolved} hint="Resolved or closed" tone="success" />
      </div>

      <Card>
        <CardHeader
          title="Service call register"
          description={
            role === "DEPT_HOD" || role === "DEPT_USER" || role === "TECHNICIAN"
              ? "Calls for your department (technicians also see calls assigned to them)."
              : "Hospital-wide breakdown calls."
          }
          action={<Badge tone="clinical">{filtered.length} shown</Badge>}
        />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[230px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search ticket, code, equipment, reporter or assignee…"
                className={`${inputClass} pl-9`}
                aria-label="Search service calls"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as TicketStatus | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by status"
            >
              <option value="ALL">All statuses</option>
              {STATUS_FILTERS.map((status) => (
                <option key={status} value={status}>
                  {TICKET_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value as TicketPriority | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by priority"
            >
              <option value="ALL">All priorities</option>
              {PRIORITY_FILTERS.map((priority) => (
                <option key={priority} value={priority}>
                  {TICKET_PRIORITY_LABELS[priority]}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title={data.loading ? "Loading service calls…" : "No service calls match"}
              description={
                data.loading
                  ? "Reading breakdown_tickets with your role scope."
                  : "Raise a new service call or adjust the filters."
              }
              action={
                canCreate && data.tickets.length === 0 ? (
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    Create the first service call
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Ticket</th>
                    <th className="px-3 py-2.5">Asset</th>
                    <th className="px-3 py-2.5">Priority</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Assignee</th>
                    <th className="px-3 py-2.5">Reported</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((ticket) => (
                    <tr key={ticket.ticket_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedTicketId(ticket.ticket_id)}
                          className="font-mono text-xs font-bold text-clinical-700 hover:underline"
                        >
                          {ticket.ticket_no}
                        </button>
                        <p className="mt-0.5 max-w-[260px] truncate text-[11px] text-slate-500">
                          {ticket.fault_description}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono text-[11px] font-semibold text-slate-700">
                          {ticket.asset?.permanent_asset_code ?? "—"}
                        </p>
                        <p className="text-xs text-slate-700">{ticket.catalog?.equipment_name ?? "—"}</p>
                        <p className="text-[11px] text-slate-500">{ticket.department?.dept_name ?? "—"}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={TICKET_PRIORITY_TONES[ticket.priority]}>
                          {TICKET_PRIORITY_LABELS[ticket.priority]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={TICKET_STATUS_TONES[ticket.status]}>
                          {TICKET_STATUS_LABELS[ticket.status]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {ticket.assignee?.full_name ?? "Unassigned"}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">
                        {formatDateTime(ticket.reported_at)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Button size="sm" variant="secondary" onClick={() => setSelectedTicketId(ticket.ticket_id)}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!canCreate ? (
            <Banner tone="info" title="Read-only call creation">
              Creating service calls is limited to admins, BME staff and department users. You can still work the calls
              assigned to you.
            </Banner>
          ) : null}
        </CardBody>
      </Card>

      {canCreate && createOpen ? (
        <CreateServiceCallModal
          assets={selectableAssets}
          catalogs={data.catalogs}
          onClose={closeCreate}
          onSubmit={async (input) => {
            const ticket = await data.createTicket(input);
            setFeedback({
              tone: "success",
              message: `${ticket.ticket_no} raised. The asset is now under maintenance.`,
            });
          }}
        />
      ) : null}

      {selectedTicket && role && appUser ? (
        <TicketDetailModal
          ticket={selectedTicket}
          role={role}
          spares={data.spares}
          spareTransactions={data.spareTransactions}
          gatePasses={data.gatePasses}
          vendors={data.vendors}
          users={data.users}
          onClose={closeDetail}
          onAssign={(userId, status) => data.assignTicket(selectedTicket, userId, status)}
          onAddNote={(note) => data.addVendorNote(selectedTicket, note)}
          onResolve={(notes, downtime) => data.resolveTicket(selectedTicket, notes, downtime)}
          onCloseTicket={() => data.closeTicket(selectedTicket)}
          onIssueSpare={(spareId, quantity, remarks) =>
            data.issueSpare(selectedTicket, spareId, quantity, remarks)
          }
          onCreateGatePass={async (input) => {
            await data.createGatePass({ ticket: selectedTicket, ...input });
          }}
          onReturnGatePass={(gatePass) => data.returnGatePass(gatePass)}
        />
      ) : null}

      {selectedTicketId && !selectedTicket && !data.loading ? (
        <Banner tone="warning" title="Service call not found">
          That ticket is not in your visible scope.
          <button
            type="button"
            onClick={closeDetail}
            className="ml-2 font-semibold underline underline-offset-2"
          >
            Dismiss
          </button>
        </Banner>
      ) : null}

      {stats.critical > 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          {stats.critical} critical call(s) are still open. Assign a BME engineer and consider an external gate pass.
        </div>
      ) : null}
    </div>
  );
}
