import { TextField } from "@/components/ui/TextField";
import { formatCount } from "@/lib/display";
import { NumericInput } from "@/components/ui/NumericInput";
import { limits } from "@/lib/numbers";
import { useMemo, useState, type FormEvent } from "react";
import { Check, ClipboardList, FileUp, Plus, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass, textareaClass } from "@/components/ui/Form";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { DocumentLink } from "@/components/documents/DocumentLink";
import { INDENT_LABELS, INDENT_TONES, FUNDING_LABELS, RISK_LABELS } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { formatCurrency, formatDate, formatDateTime, humanizeEnum } from "@/lib/format";
import { indentErrors, InvalidIndentPdf } from "@/lib/indentValidation";
import type { IndentWithRefs, RaiseIndentInput } from "@/hooks/useProcurementData";
import type { FundingCategory, MasterCatalogRow, UserRole, UserRow } from "@/types/bmamms";

const FUNDING_OPTIONS: FundingCategory[] = ["PLAN_FUND", "CSR", "DONATION", "HOSPITAL_FUND"];

export function IndentsTab({
  indents,
  catalogs,
  loading,
  role,
  appUser,
  departmentLabel,
  onRaise,
  onApprove,
  onReject,
}: {
  indents: IndentWithRefs[];
  catalogs: MasterCatalogRow[];
  loading: boolean;
  role: UserRole;
  appUser: UserRow | null;
  departmentLabel: string;
  onRaise: (input: RaiseIndentInput) => Promise<string>;
  onApprove: (indent: IndentWithRefs, approver: UserRow, level: "HOD" | "PRINCIPAL") => Promise<void>;
  onReject: (indent: IndentWithRefs, remarks: string) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("ALL");
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<IndentWithRefs | null>(null);
  const [approveTarget, setApproveTarget] = useState<{ indent: IndentWithRefs; level: "HOD" | "PRINCIPAL" } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const canRaise = role === "DEPT_HOD" || role === "DEPT_USER";

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return indents.filter((row) => {
      if (status !== "ALL" && row.status !== status) return false;
      if (!term) return true;
      return [
        row.indent_no,
        row.catalog?.equipment_name,
        row.department?.dept_name,
        row.department?.dept_code,
        row.requester?.full_name,
        row.po?.po_number,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [indents, search, status]);

  function approvalLevel(row: IndentWithRefs): "HOD" | "PRINCIPAL" | null {
    if (role === "DEPT_HOD" && row.status === "PENDING_HOD" && row.department_id === appUser?.department_id) {
      return "HOD";
    }
    if (role === "HOSPITAL_ADMIN" && row.status === "PENDING_PRINCIPAL") return "PRINCIPAL";
    return null;
  }

  async function submitApproval() {
    if (!approveTarget || !appUser) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      await onApprove(approveTarget.indent, appUser, approveTarget.level);
      setFeedback({
        tone: "success",
        message:
          approveTarget.level === "HOD"
            ? `${approveTarget.indent.indent_no} forwarded to the Principal.`
            : `${approveTarget.indent.indent_no} approved for purchase.`,
      });
      setApproveTarget(null);
    } catch (cause) {
      setFeedback({ tone: "danger", message: friendlyError(cause) });
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader
          title="Equipment indents"
          description={
            role === "DEPT_HOD" || role === "DEPT_USER"
              ? `Showing indents raised by ${departmentLabel}.`
              : role === "PURCHASE_DEPT" || role === "ACCOUNTS_ADMIN"
                ? "Showing approved and PO-uploaded indents ready for procurement."
                : "Every indent in the hospital, with the HOD review and Principal approval."
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              {canRaise ? (
                <Button size="sm" icon={<Plus className="size-3.5" aria-hidden="true" />} onClick={() => setRaiseOpen(true)}>
                  Raise new indent
                </Button>
              ) : null}
            </div>
          }
        />
        <CardBody className="space-y-3">
          {feedback ? (
            <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
              {feedback.message}
            </Banner>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search indent no, item, department, PO…"
                className={`${inputClass} pl-9`}
                aria-label="Search indents"
              />
            </div>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={`${selectClass} w-auto`}
              aria-label="Filter indent status"
            >
              <option value="ALL">All statuses</option>
              {Object.entries(INDENT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <p className="text-[13px] text-stone-500 tabular-nums">There {filtered.length === 1 ? "is" : "are"} {formatCount(filtered.length, "indent")}.</p>
          {filtered.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={loading ? "Loading indents…" : "No indents match"}
              description={
                loading
                  ? "Loading purchase requests."
                  : canRaise
                    ? "Raise the first indent for your department to start the approval chain."
                    : "No indents match the current filters."
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Indent</th>
                    <th className="px-3 py-2.5">Item & quantity</th>
                    <th className="px-3 py-2.5">Department</th>
                    <th className="px-3 py-2.5">Funding / cost</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Documents</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((row) => {
                    const level = approvalLevel(row);
                    return (
                      <tr key={row.indent_id} className="align-top hover:bg-slate-50/70">
                        <td className="px-3 py-3">
                          <p className="font-mono text-xs font-semibold text-slate-800">{row.indent_no}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{formatDate(row.created_at)}</p>
                          <p className="text-[11px] text-slate-500">{row.requester?.full_name ?? "Unknown requester"}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-slate-800">{row.catalog?.equipment_name ?? "Catalogue item removed"}</p>
                          <p className="text-xs text-slate-500">
                            Qty {row.quantity}
                            {row.status === "FULFILLED" ? ` · ${row.registered_count}/${row.quantity} registered` : ""}
                          </p>
                          {row.justification ? (
                            <p className="mt-1 line-clamp-2 max-w-xs text-[11px] text-slate-500">{row.justification}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600">
                          {row.department ? `${row.department.dept_name} (${row.department.dept_code})` : "Not set"}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600">
                          <p>{FUNDING_LABELS[row.funding_category] ?? row.funding_category}</p>
                          <p className="font-semibold text-slate-800">{formatCurrency(row.approx_cost)}</p>
                        </td>
                        <td className="px-3 py-3">
                          <Badge status tone={INDENT_TONES[row.status]}>{INDENT_LABELS[row.status]}</Badge>
                          {row.hod_approved_at && (
                            <p className="mt-1 text-xs text-stone-500">Forwarded {formatDateTime(row.hod_approved_at)}</p>
                          )}
                          {row.status === "PENDING_PRINCIPAL" && (
                            <p className="mt-1 text-xs text-stone-500">Pending Principal Approval</p>
                          )}
                          {row.rejection_remarks ? (
                            <p className="mt-1 max-w-[180px] text-[10px] leading-snug text-rose-600">{row.rejection_remarks}</p>
                          ) : null}
                          {row.po ? (
                            <p className="mt-1 text-[10px] text-clinical-700">PO {row.po.po_number}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <DocumentLink path={row.supporting_doc_url} label="Supporting PDF" />
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-end gap-1">
                            {level ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="success"
                                  icon={<Check className="size-3.5" aria-hidden="true" />}
                                  onClick={() => setApproveTarget({ indent: row, level })}
                                >
                                  {level === "HOD" ? "Forward" : "Approve"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={<X className="size-3.5" aria-hidden="true" />}
                                  onClick={() => setRejectTarget(row)}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : (
                              <span className="text-[11px] italic text-slate-400">No action</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {raiseOpen ? (
        <RaiseIndentModal
          catalogs={catalogs}
          appUser={appUser}
          role={role}
          departmentLabel={departmentLabel}
          onClose={() => setRaiseOpen(false)}
          onSubmit={async (input) => {
            const indentNo = await onRaise(input);
            setRaiseOpen(false);
            setFeedback({ tone: "success", message: `${indentNo} raised and sent for approval.` });
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        title={approveTarget?.level === "HOD" ? "Forward to Principal?" : "Approve as Principal?"}
        message={
          approveTarget ? (
            <div className="space-y-2">
              <p>
                <strong>{approveTarget.indent.catalog?.equipment_name ?? approveTarget.indent.indent_no}</strong> · Qty{" "}
                {approveTarget.indent.quantity} · {formatCurrency(approveTarget.indent.approx_cost)}
              </p>
              <p>
                {approveTarget.level === "HOD"
                  ? "Send this indent to the Principal for final approval."
                  : "Moves the indent from Pending Principal Approval to Approved for Purchase."}
              </p>
            </div>
          ) : null
        }
        confirmLabel={approveTarget?.level === "HOD" ? "Forward" : "Approve"}
        tone="primary"
        busy={actionBusy}
        onCancel={() => setApproveTarget(null)}
        onConfirm={() => void submitApproval()}
      />

      {rejectTarget ? (
        <RejectIndentModal
          indent={rejectTarget}
          onClose={() => setRejectTarget(null)}
          onSubmit={async (remarks) => {
            await onReject(rejectTarget, remarks);
            setRejectTarget(null);
            setFeedback({ tone: "success", message: `${rejectTarget.indent_no} rejected with remarks.` });
          }}
        />
      ) : null}
    </>
  );
}

function RaiseIndentModal({
  catalogs,
  appUser,
  role,
  departmentLabel,
  onClose,
  onSubmit,
}: {
  catalogs: MasterCatalogRow[];
  appUser: UserRow | null;
  role: UserRole;
  departmentLabel: string;
  onClose: () => void;
  onSubmit: (input: RaiseIndentInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    catalog_id: "",
    quantity: "1",
    funding_category: "PLAN_FUND" as FundingCategory,
    approx_cost: "",
    justification: "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [attempted, setAttempted] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const errors = indentErrors({ ...form, file });
  const selectedCatalog = catalogs.find((row) => row.catalog_id === form.catalog_id);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    setError(null);
    if (!file || pdfError || Object.values(errors).some(Boolean)) return;
    if (!appUser?.hospital_id) {
      setError("No hospital context is available.");
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        ...form,
        quantity: Number(form.quantity),
        approx_cost: Number(form.approx_cost),
        justification: form.justification.trim(),
        file,
      });
    } catch (cause) {
      if (cause instanceof InvalidIndentPdf) setPdfError(cause.message);
      else setError(friendlyError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Raise new equipment indent"
      description={`Department: ${departmentLabel}. The approval chain starts automatically based on your role.`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="raise-indent-form" loading={saving} icon={<FileUp className="size-4" aria-hidden="true" />}>
            Submit indent
          </Button>
        </>
      }
    >
      <form id="raise-indent-form" onInvalidCapture={() => setAttempted(true)} onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <Field label="Catalogue item" required htmlFor="indent-catalog" error={attempted ? errors.catalog : null}>
          <select
            id="indent-catalog"
            value={form.catalog_id}
            onChange={(event) => setForm((prev) => ({ ...prev, catalog_id: event.target.value }))}
            className={selectClass}
            required
          >
            <option value="">Select equipment or furniture…</option>
            {catalogs.map((catalog) => (
              <option key={catalog.catalog_id} value={catalog.catalog_id}>
                {catalog.equipment_name}
                {catalog.model_no ? ` · ${catalog.model_no}` : ""} ({humanizeEnum(catalog.asset_category)})
              </option>
            ))}
          </select>
        </Field>

        {selectedCatalog ? (
          <div className="flex flex-wrap gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span>Manufacturer: {selectedCatalog.manufacturer ?? "Not set"}</span>
            <span>· Default risk: {RISK_LABELS[selectedCatalog.default_risk_level]}</span>
            <span>· Lifespan: {selectedCatalog.expected_lifespan_years ? formatCount(selectedCatalog.expected_lifespan_years, "year") : "Not set"}</span>
          </div>
        ) : null}

        <FormGrid>
          <Field label="Quantity" required htmlFor="indent-quantity">
            <NumericInput
              id="indent-quantity"
              rule={limits.indent}
              value={form.quantity}
              onValueChange={value => setForm(prev => ({ ...prev, quantity: value }))}
              required
            />
          </Field>
          <Field label="Funding category" required htmlFor="indent-funding">
            <select
              id="indent-funding"
              value={form.funding_category}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, funding_category: event.target.value as FundingCategory }))
              }
              className={selectClass}
            >
              {FUNDING_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {FUNDING_LABELS[option]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Approximate cost (₹)" required htmlFor="indent-cost" hint="Whole-indent estimate up to ₹100 crore.">
            <NumericInput
              id="indent-cost"
              rule={limits.amount}
              value={form.approx_cost}
              onValueChange={value => setForm(prev => ({ ...prev, approx_cost: value }))}
              required
              placeholder="e.g. 1250000"
            />
          </Field>
          <Field label="Approval route" hint="Set by your role. No manual status entry.">
            <div className="rounded-lg border border-stone-200/90 bg-stone-50 px-3 py-2 text-sm text-stone-600">
              {role === "DEPT_HOD" ? "Forwarded to Principal" : "Pending HOD Review (then Principal)"}
            </div>
          </Field>
        </FormGrid>

        <Field label="Justification" required htmlFor="indent-justification"
          error={attempted ? errors.justification : null}
          hint={`At least 10 characters. ${form.justification.trim().length} / 1,000`}>
          <TextField rule="justification" multiline
            id="indent-justification"
            required
            value={form.justification}
            onValueChange={(draft) => setForm((prev) => ({ ...prev, justification: draft }))}
            className={textareaClass}
            placeholder="Clinical need, replacement reason, expected utilisation…"
          />
        </Field>

        <Field
          label="Supporting PDF"
          htmlFor="indent-doc"
          required
          error={pdfError || (attempted || file ? errors.file : null)}
          hint="Required (PDF only, max 50 MB). Stored privately for your hospital."
        >
          <input
            id="indent-doc"
            required
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => { setPdfError(""); setFile(event.target.files?.[0] ?? null); }}
            className={`${inputClass} h-[38px] py-1 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-stone-100 file:px-2.5 file:py-1.5 file:font-medium file:text-stone-700`}
          />
          {file ? <p className="mt-1 text-[11px] text-slate-500">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p> : null}
        </Field>
      </form>
    </Modal>
  );
}

function RejectIndentModal({
  indent,
  onClose,
  onSubmit,
}: {
  indent: IndentWithRefs;
  onClose: () => void;
  onSubmit: (remarks: string) => Promise<void>;
}) {
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (remarks.trim().length < 5) {
      setError("Rejection remarks are required (at least 5 characters).");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(remarks.trim());
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Reject ${indent.indent_no}`}
      description="Remarks are stored on the indent and shown to the requester."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="reject-indent-form" variant="danger" loading={saving}>
            Reject indent
          </Button>
        </>
      }
    >
      <form id="reject-indent-form" onSubmit={handleSubmit} className="space-y-3">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {indent.catalog?.equipment_name ?? "Catalogue item"} · Qty {indent.quantity} ·{" "}
          {formatCurrency(indent.approx_cost)}
        </p>
        <Field label="Rejection remarks" required htmlFor="reject-remarks">
          <TextField rule="description" multiline
            id="reject-remarks"
            value={remarks}
            onValueChange={(draft) => setRemarks(draft)}
            className={textareaClass}
            placeholder="Why is this indent being rejected?"
            required
          />
        </Field>
      </form>
    </Modal>
  );
}
