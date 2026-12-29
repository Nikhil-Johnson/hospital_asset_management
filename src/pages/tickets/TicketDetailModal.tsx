import { validateText } from "@/lib/validation";
import { TextField } from "@/components/ui/TextField";
import { DatePicker } from "@/components/ui/DatePicker";
import { formatCount } from "@/lib/display";
import { NumericInput } from "@/components/ui/NumericInput";
import { limits, numericError } from "@/lib/numbers";
import { useState } from "react";
import {
  CheckCircle2,
  MessageSquare,
  RotateCcw,
  UserCheck,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass, textareaClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import {
  GATE_PASS_PURPOSE_LABELS,
  GATE_PASS_STATUS_LABELS,
  ROLE_LABELS,
  GATE_PASS_STATUS_TONES,
  OPERATIONAL_LABELS,
  STATUS_TONES,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_TONES,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_TONES,
  VENDOR_TYPE_LABELS,
} from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { formatDateTime, todayIso } from "@/lib/format";
import type {
  GatePassPurpose,
  SpareRow,
  UserRole,
  UserRow,
  VendorRow,
} from "@/types/bmamms";
import type { GatePassWithRefs, SpareTxnWithRefs, TicketWithRefs } from "@/hooks/useTicketsData";

type DetailTab = "overview" | "spares" | "gate";

const PURPOSES: GatePassPurpose[] = ["EXTERNAL_REPAIR", "CALIBRATION", "DEMO_RETURN"];

export function TicketDetailModal({
  ticket,
  role,
  spares,
  spareTransactions,
  gatePasses,
  vendors,
  users,
  onClose,
  onAssign,
  onAddNote,
  onResolve,
  onCloseTicket,
  onIssueSpare,
  onCreateGatePass,
  onReturnGatePass,
}: {
  ticket: TicketWithRefs;
  role: UserRole;
  spares: SpareRow[];
  spareTransactions: SpareTxnWithRefs[];
  gatePasses: GatePassWithRefs[];
  vendors: VendorRow[];
  users: UserRow[];
  onClose: () => void;
  onAssign: (userId: string, status: "ASSIGNED" | "IN_PROGRESS") => Promise<void>;
  onAddNote: (note: string) => Promise<void>;
  onResolve: (notes: string, downtime: number) => Promise<void>;
  onCloseTicket: () => Promise<void>;
  onIssueSpare: (spareId: string, quantity: number, remarks: string | null) => Promise<void>;
  onCreateGatePass: (input: {
    vendorId: string;
    purpose: GatePassPurpose;
    outwardDate: string;
    expectedReturnDate: string | null;
  }) => Promise<void>;
  onReturnGatePass: (gatePass: GatePassWithRefs) => Promise<void>;
}) {
  const [tab, setTab] = useState<DetailTab>("overview");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [assignUserId, setAssignUserId] = useState(ticket.assigned_to ?? "");
  const [assignStatus, setAssignStatus] = useState<"ASSIGNED" | "IN_PROGRESS">(
    ticket.status === "ASSIGNED" ? "ASSIGNED" : "IN_PROGRESS",
  );
  const [note, setNote] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState(ticket.resolution_notes ?? "");
  const [downtime, setDowntime] = useState(String(ticket.downtime_hours ?? ""));
  const [spareId, setSpareId] = useState("");
  const [spareQty, setSpareQty] = useState("1");
  const [spareRemarks, setSpareRemarks] = useState("");
  const [gateVendorId, setGateVendorId] = useState("");
  const [gatePurpose, setGatePurpose] = useState<GatePassPurpose>("EXTERNAL_REPAIR");
  const [gateOutwardDate, setGateOutwardDate] = useState(todayIso());
  const [gateExpectedReturn, setGateExpectedReturn] = useState("");

  const isClosed = ticket.status === "CLOSED";
  const isResolved = ticket.status === "RESOLVED" || isClosed;

  const canAssign = ["BME_ENGINEER", "HOSPITAL_ADMIN", "SUPER_ADMIN"].includes(role) && !isResolved;
  const canNote = ["BME_ENGINEER", "BME_STAFF", "HOSPITAL_ADMIN", "SUPER_ADMIN"].includes(role) && !isClosed;
  const canResolve = ["BME_STAFF", "BME_ENGINEER"].includes(role) && !isResolved;
  const canClose = role === "BME_ENGINEER" && !isClosed;
  const canIssueSpare = ["BME_STAFF", "BME_ENGINEER", "TECHNICIAN", "SUPER_ADMIN"].includes(role) && !isClosed;
  const canGatePass = ["BME_STAFF", "BME_ENGINEER", "HOSPITAL_ADMIN", "SUPER_ADMIN"].includes(role) && !isClosed;

  const staff = users.filter((user) =>
    ["BME_ENGINEER", "BME_STAFF", "TECHNICIAN"].includes(user.role),
  );
  const ticketSpares = spareTransactions.filter((txn) => txn.ticket_id === ticket.ticket_id);
  const ticketGatePasses = gatePasses.filter((pass) => pass.ticket_id === ticket.ticket_id);
  const issuableSpares = spares.filter((spare) => spare.current_stock > 0);
  const openPasses = ticketGatePasses.filter((pass) => pass.status === "OUTWARD");

  async function run(key: string, action: () => Promise<void>, message: string): Promise<boolean> {
    setBusy(key);
    setError(null);
    setSuccess(null);
    try {
      await action();
      setSuccess(message);
      return true;
    } catch (cause) {
      setError(friendlyError(cause));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${ticket.ticket_no} · ${ticket.asset?.permanent_asset_code ?? "Asset"}`}
      description={ticket.catalog?.equipment_name ?? undefined}
      size="3xl"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close window
        </Button>
      }
    >
      <div className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        {success ? (
          <Banner tone="success" onDismiss={() => setSuccess(null)}>
            {success}
          </Banner>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Badge status tone={TICKET_STATUS_TONES[ticket.status]}>{TICKET_STATUS_LABELS[ticket.status]}</Badge>
          <Badge status tone={TICKET_PRIORITY_TONES[ticket.priority]}>
            {TICKET_PRIORITY_LABELS[ticket.priority]} priority
          </Badge>
          {ticket.asset ? (
            <Badge status tone={STATUS_TONES[ticket.asset.operational_status]}>{OPERATIONAL_LABELS[ticket.asset.operational_status]}</Badge>
          ) : null}
          {openPasses.length > 0 ? (
            <Badge tone="warning">{formatCount(openPasses.length, "open gate pass", "open gate passes")}</Badge>
          ) : null}
          <span className="ml-auto text-[11px] text-slate-500">Reported {formatDateTime(ticket.reported_at)}</span>
        </div>

        <Tabs
          ariaLabel="Service call detail tabs"
          active={tab}
          onChange={setTab}
          tabs={[
            {
              key: "overview",
              label: "Overview",
            },
            {
              key: "spares",
              label: "Spares",
            },
            {
              key: "gate",
              label: "Gate passes",
            },
          ]}
        />

        {tab === "overview" ? (
          <div className="space-y-4">
            <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-600 sm:grid-cols-3">
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Department</span>
                {ticket.department?.dept_name ?? "Not set"}
              </span>
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Reported by</span>
                {ticket.reporter?.full_name ?? "Not set"}
              </span>
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Assignee</span>
                {ticket.assignee?.full_name ?? "Unassigned"}
              </span>
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Resolved</span>
                {formatDateTime(ticket.resolved_at)}
              </span>
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Downtime</span>
                {ticket.downtime_hours !== null ? `${ticket.downtime_hours} hours` : "Not set"}
              </span>
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Closed</span>
                {formatDateTime(ticket.closed_at)}
              </span>
            </div>

            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Fault description</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{ticket.fault_description}</p>
            </div>

            {ticket.vendor_communication_notes ? (
              <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-700">
                  <MessageSquare className="size-3.5" aria-hidden="true" />
                  Vendor communication
                </p>
                <pre className="mt-1 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                  {ticket.vendor_communication_notes}
                </pre>
              </div>
            ) : null}

            {ticket.resolution_notes ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Resolution
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{ticket.resolution_notes}</p>
              </div>
            ) : null}

            {canAssign ? (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <UserCheck className="size-3.5" aria-hidden="true" />
                  Assignment
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="min-w-[200px] flex-1">
                    <select
                      value={assignUserId}
                      onChange={(event) => setAssignUserId(event.target.value)}
                      className={selectClass}
                      aria-label="Assign to"
                    >
                      <option value="">Select Biomedical Staff or Technician…</option>
                      {staff.map((user) => (
                        <option key={user.user_id} value={user.user_id}>
                          {user.full_name} · {ROLE_LABELS[user.role]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <select
                    value={assignStatus}
                    onChange={(event) => setAssignStatus(event.target.value as "ASSIGNED" | "IN_PROGRESS")}
                    className={`${selectClass} w-auto`}
                    aria-label="Ticket status after assignment"
                  >
                    <option value="ASSIGNED">Assigned</option>
                    <option value="IN_PROGRESS">In Progress</option>
                  </select>
                  <Button
                    size="sm"
                    loading={busy === "assign"}
                    disabled={!assignUserId}
                    onClick={() =>
                      void run(
                        "assign",
                        () => onAssign(assignUserId, assignStatus),
                        "Ticket assignment saved.",
                      )
                    }
                  >
                    Save assignment
                  </Button>
                </div>
              </div>
            ) : null}

            {canNote ? (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <MessageSquare className="size-3.5" aria-hidden="true" />
                  Append vendor / service note
                </p>
                <TextField rule="note" multiline
                  value={note}
                  onValueChange={(draft) => setNote(draft)}
                  className={`${textareaClass} mt-2 min-h-[64px]`}
                  placeholder="Call logged with vendor, engineer ETA, parts ordered…"
                />
                <div className="mt-2 flex justify-end">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === "note"}
                    disabled={Boolean(validateText(note, "note", true))}
                    onClick={() => {
                      void run(
                        "note",
                        () => onAddNote(note),
                        "Vendor note appended with an ISO timestamp.",
                      ).then((ok) => {
                        if (ok) setNote("");
                      });
                    }}
                  >
                    Append note
                  </Button>
                </div>
              </div>
            ) : null}

            {canResolve ? (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <Wrench className="size-3.5" aria-hidden="true" />
                  Resolve call
                </p>
                <FormGrid>
                  <Field label="Resolution notes" required htmlFor="ticket-resolution" className="sm:col-span-2">
                    <TextField rule="description" multiline required
                      id="ticket-resolution"
                      value={resolutionNotes}
                      onValueChange={(draft) => setResolutionNotes(draft)}
                      className={textareaClass}
                      placeholder="Root cause, parts replaced, functional verification…"
                    />
                  </Field>
                  <Field label="Downtime hours" htmlFor="ticket-downtime">
                    <NumericInput
                      id="ticket-downtime"
                      rule={limits.downtime}
                      value={downtime}
                      onValueChange={setDowntime}
                      placeholder="e.g. 6"
                    />
                  </Field>
                </FormGrid>
                <div className="mt-2 flex justify-end">
                  <Button
                    size="sm"
                    variant="success"
                    loading={busy === "resolve"}
                    disabled={Boolean(validateText(resolutionNotes, "description", true)) || Boolean(numericError(downtime, limits.downtime))}
                    onClick={() =>
                      void run(
                        "resolve",
                        () => onResolve(resolutionNotes, downtime === "" ? 0 : Number(downtime)),
                        "Call resolved. The asset stays under maintenance until it is closed.",
                      )
                    }
                  >
                    Mark resolved
                  </Button>
                </div>
              </div>
            ) : null}

            {canClose ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-clinical-200 bg-clinical-50 px-3 py-2">
                <p className="text-xs text-clinical-900">
                  Closing restores the asset to Active. Outward gate passes must be returned first.
                </p>
                <Button
                  size="sm"
                  loading={busy === "close"}
                  disabled={ticket.outward_gate_passes > 0}
                  onClick={() => void run("close", onCloseTicket, "Call closed and asset restored to Active.")}
                >
                  Close service call
                </Button>
              </div>
            ) : null}

            {isClosed ? (
              <Banner tone="info" title="Call closed">
                This service call is closed and the asset was restored to active. Reopen by raising a new call.
              </Banner>
            ) : null}
          </div>
        ) : tab === "spares" ? (
          <div className="space-y-4">
            {canIssueSpare ? (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Issue spare to this call</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-[2fr_auto_2fr]">
                  <select
                    value={spareId}
                    onChange={(event) => setSpareId(event.target.value)}
                    className={selectClass}
                    aria-label="Spare part"
                  >
                    <option value="">Select spare…</option>
                    {issuableSpares.map((spare) => (
                      <option key={spare.spare_id} value={spare.spare_id}>
                        {spare.spare_code} · {spare.spare_name} ({spare.current_stock} in stock)
                      </option>
                    ))}
                  </select>
                  <NumericInput
                    rule={limits.stock}
                    value={spareQty}
                    onValueChange={setSpareQty}
                    required
                    className={`${inputClass} w-24`}
                    aria-label="Issue quantity"
                  />
                  <TextField rule="note"
                    value={spareRemarks}
                    onValueChange={(draft) => setSpareRemarks(draft)}
                    className={inputClass}
                    placeholder="Remarks (optional)"
                    aria-label="Spare issue remarks"
                  />
                </div>
                <div className="mt-2 flex justify-end">
                  <Button
                    size="sm"
                    loading={busy === "spare"}
                    disabled={!spareId || Boolean(validateText(spareRemarks, "note")) || Boolean(numericError(spareQty, limits.stock, true))}
                    onClick={() => {
                      void run(
                        "spare",
                        () => onIssueSpare(spareId, Number(spareQty), spareRemarks || null),
                        "Spare issued. Stock levels have been updated.",
                      ).then((ok) => {
                        if (ok) {
                          setSpareId("");
                          setSpareQty("1");
                          setSpareRemarks("");
                        }
                      });
                    }}
                  >
                    Issue spare
                  </Button>
                </div>
              </div>
            ) : null}

            <p className="text-[13px] text-stone-500 tabular-nums">There {ticketSpares.length === 1 ? "is" : "are"} {formatCount(ticketSpares.length, "spare transaction")}.</p>
            {ticketSpares.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500">
                No spare parts issued against this call yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Spare</th>
                      <th className="px-3 py-2">Quantity</th>
                      <th className="px-3 py-2">Issued by</th>
                      <th className="px-3 py-2">When</th>
                      <th className="px-3 py-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ticketSpares.map((txn) => (
                      <tr key={txn.spare_txn_id}>
                        <td className="px-3 py-2">
                          <p className="font-mono text-[11px] font-bold text-clinical-700">
                            {txn.spare?.spare_code ?? "Not set"}
                          </p>
                          <p className="text-xs text-slate-700">{txn.spare?.spare_name ?? "Spare"}</p>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600">{txn.quantity}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{txn.actor?.full_name ?? "Not set"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{formatDateTime(txn.transacted_at)}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{txn.remarks ?? "Not set"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {canGatePass ? (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Create outward gate pass</p>
                <FormGrid>
                  <Field label="Vendor / receiving agency" required htmlFor="gate-vendor">
                    <select
                      id="gate-vendor"
                      value={gateVendorId}
                      onChange={(event) => setGateVendorId(event.target.value)}
                      className={selectClass}
                    >
                      <option value="">Select vendor…</option>
                      {vendors.map((vendor) => (
                        <option key={vendor.vendor_id} value={vendor.vendor_id}>
                          {vendor.vendor_name} · {VENDOR_TYPE_LABELS[vendor.vendor_type]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Purpose" required htmlFor="gate-purpose">
                    <select
                      id="gate-purpose"
                      value={gatePurpose}
                      onChange={(event) => setGatePurpose(event.target.value as GatePassPurpose)}
                      className={selectClass}
                    >
                      {PURPOSES.map((purpose) => (
                        <option key={purpose} value={purpose}>
                          {GATE_PASS_PURPOSE_LABELS[purpose]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Outward date" required htmlFor="gate-outward">
                    <DatePicker
                      required id="gate-outward"
                      value={gateOutwardDate}
                      onChange={(date) => setGateOutwardDate(date)}
                    />
                  </Field>
                  <Field label="Expected return" htmlFor="gate-return">
                    <DatePicker
                      min={gateOutwardDate} id="gate-return"
                      value={gateExpectedReturn}
                      onChange={(date) => setGateExpectedReturn(date)}
                    />
                  </Field>
                </FormGrid>
                <div className="mt-2 flex justify-end">
                  <Button
                    size="sm"
                    loading={busy === "gate"}
                    disabled={!gateVendorId || !gateOutwardDate || (!!gateExpectedReturn && gateExpectedReturn < gateOutwardDate)}
                    onClick={() => {
                      void run(
                        "gate",
                        () =>
                          onCreateGatePass({
                            vendorId: gateVendorId,
                            purpose: gatePurpose,
                            outwardDate: gateOutwardDate,
                            expectedReturnDate: gateExpectedReturn || null,
                          }),
                        "Gate pass raised. Asset marked External Service.",
                      ).then((ok) => {
                        if (ok) {
                          setGateVendorId("");
                          setGateExpectedReturn("");
                        }
                      });
                    }}
                  >
                    Raise gate pass
                  </Button>
                </div>
              </div>
            ) : null}

            <p className="text-[13px] text-stone-500 tabular-nums">There {ticketGatePasses.length === 1 ? "is" : "are"} {formatCount(ticketGatePasses.length, "gate pass", "gate passes")}.</p>
            {ticketGatePasses.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500">
                No gate passes raised for this call.
              </p>
            ) : (
              <div className="space-y-2">
                {ticketGatePasses.map((pass) => (
                  <div
                    key={pass.gate_pass_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold text-clinical-700">{pass.gate_pass_no}</p>
                      <p className="text-xs text-slate-700">
                        {GATE_PASS_PURPOSE_LABELS[pass.purpose]} · {pass.vendor?.vendor_name ?? "Vendor"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Outward {formatDateTime(pass.outward_date)}
                        {pass.expected_return_date ? ` · expected ${formatDateTime(pass.expected_return_date)}` : ""}
                        {pass.inward_date ? ` · returned ${formatDateTime(pass.inward_date)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge status tone={GATE_PASS_STATUS_TONES[pass.status]}>{GATE_PASS_STATUS_LABELS[pass.status]}</Badge>
                      {pass.status === "OUTWARD" && canGatePass ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busy === `return-${pass.gate_pass_id}`}
                          icon={<RotateCcw className="size-3.5" aria-hidden="true" />}
                          onClick={() =>
                            void run(
                              `return-${pass.gate_pass_id}`,
                              () => onReturnGatePass(pass),
                              "Asset marked returned; status restored.",
                            )
                          }
                        >
                          Mark returned
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
