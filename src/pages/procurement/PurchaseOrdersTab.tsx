import { useAuth } from "@/context/AuthContext";
import { exportReportPdf } from "@/lib/exports";
import { TextField } from "@/components/ui/TextField";
import { DatePicker } from "@/components/ui/DatePicker";
import { formatCount } from "@/lib/display";
import { NumericInput } from "@/components/ui/NumericInput";
import { limits } from "@/lib/numbers";
import { useMemo, useState, type FormEvent } from "react";
import { FileUp, PackageCheck, Plus, Search, Truck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { DocumentLink } from "@/components/documents/DocumentLink";
import { INDENT_LABELS, INDENT_TONES, VENDOR_TYPE_LABELS } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { formatCurrency, formatDate, todayIso } from "@/lib/format";
import { uploadHospitalDocument } from "@/lib/storage";
import type {
  IndentWithRefs,
  PurchaseOrderInput,
  PurchaseOrderWithRefs,
} from "@/hooks/useProcurementData";
import type { UserRow, VendorRow } from "@/types/bmamms";

function downloadSummary(po: PurchaseOrderWithRefs, hospital: string) {
  exportReportPdf({
    hospital,
    title: "Purchase order summary",
    fileBase: po.po_number.replace(/[^a-z0-9_-]/gi, "_") + "-summary",
    subtitle: po.po_number,
    kpis: [
      { label: "Order date", value: formatDate(po.po_date) },
      { label: "Indent", value: po.indent?.indent_no ?? "Not set" },
      { label: "Total amount", value: formatCurrency(po.total_amount) },
    ],
    columns: [
      { key: "vendor", label: "Vendor" }, { key: "department", label: "Department" },
      { key: "equipment", label: "Equipment" }, { key: "model", label: "Model" },
      { key: "requested", label: "Indent quantity", align: "right" },
    ],
    rows: [{ vendor: po.vendor?.vendor_name ?? "Not set", department: po.department?.dept_name ?? "Not set",
      equipment: po.catalog?.equipment_name ?? "Not set", model: po.catalog?.model_no ?? "Not set",
      requested: po.indent?.quantity ?? "Not set" }],
  });
}

export function PurchaseOrdersTab({
  indents,
  purchaseOrders,
  vendors,
  appUser,
  canUpload,
  onUpload,
}: {
  indents: IndentWithRefs[];
  purchaseOrders: PurchaseOrderWithRefs[];
  vendors: VendorRow[];
  appUser: UserRow | null;
  canUpload: boolean;
  onUpload: (input: PurchaseOrderInput) => Promise<void>;
}) {
  const { hospitalName } = useAuth();
  const [search, setSearch] = useState("");
  const [modalTarget, setModalTarget] = useState<IndentWithRefs | "new" | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const awaiting = useMemo(
    () => indents.filter((row) => row.status === "APPROVED_FOR_PURCHASE"),
    [indents],
  );

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return purchaseOrders;
    return purchaseOrders.filter((row) =>
      [row.po_number, row.vendor?.vendor_name, row.indent?.indent_no, row.catalog?.equipment_name]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term)),
    );
  }, [purchaseOrders, search]);

  const totalAwarded = purchaseOrders.reduce((sum, row) => sum + row.total_amount, 0);

  return (
    <>
      <div className="space-y-4">
        {feedback ? (
          <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
            {feedback.message}
          </Banner>
        ) : null}

        <Card>
          <CardHeader
            title="Indents approved for purchase"
            description="Upload the signed purchase order against an approved indent. This moves the indent to PO Uploaded."
            action={
              <div className="flex flex-wrap items-center gap-2">
                {canUpload && awaiting.length > 0 ? (
                  <Button
                    size="sm"
                    icon={<Plus className="size-3.5" aria-hidden="true" />}
                    onClick={() => setModalTarget("new")}
                  >
                    Upload PO
                  </Button>
                ) : null}
              </div>
            }
          />
          <CardBody>
            {awaiting.length === 0 ? (
              <EmptyState
                icon={PackageCheck}
                title="Nothing awaiting a PO"
                description={
                  canUpload
                    ? "Once a Principal approves an indent, it appears here for purchase order upload."
                    : "Approved indents awaiting a purchase order will appear here."
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Indent</th>
                      <th className="px-3 py-2.5">Item</th>
                      <th className="px-3 py-2.5">Department</th>
                      <th className="px-3 py-2.5 text-right">Est. cost</th>
                      <th className="px-3 py-2.5">Status</th>
                      {canUpload ? <th className="px-3 py-2.5 text-right">Action</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {awaiting.map((row) => (
                      <tr key={row.indent_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-800">{row.indent_no}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-800">{row.catalog?.equipment_name ?? "Not set"}</p>
                          <p className="text-xs text-slate-500">Qty {row.quantity}</p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{row.department?.dept_name ?? "Not set"}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-700">
                          {formatCurrency(row.approx_cost)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge status tone={INDENT_TONES[row.status]}>{INDENT_LABELS[row.status]}</Badge>
                        </td>
                        {canUpload ? (
                          <td className="px-3 py-2.5 text-right">
                            <Button size="sm" variant="secondary" onClick={() => setModalTarget(row)}>
                              + Upload PO
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Purchase orders"
            description="Signed PO documents live in the private bucket and open through short-lived signed URLs."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{formatCurrency(totalAwarded)} awarded</Badge>
              </div>
            }
          />
          <CardBody className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search PO number, vendor, indent or item…"
                className={`${inputClass} pl-9`}
                aria-label="Search purchase orders"
              />
            </div>

            <p className="text-[13px] text-stone-500 tabular-nums">There {filteredOrders.length === 1 ? "is" : "are"} {formatCount(filteredOrders.length, "purchase order")}.</p>
            {filteredOrders.length === 0 ? (
              <EmptyState
                icon={Truck}
                title="No purchase orders yet"
                description="Upload a signed PO against an approved indent to create the first record."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">PO</th>
                      <th className="px-3 py-2.5">Vendor</th>
                      <th className="px-3 py-2.5">Indent / item</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="px-3 py-2.5">Document</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((po) => (
                      <tr key={po.po_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-xs font-semibold text-slate-800">{po.po_number}</p>
                          <p className="text-[11px] text-slate-500">{formatDate(po.po_date)}</p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{po.vendor?.vendor_name ?? "Not set"}</td>
                        <td className="px-3 py-2.5">
                          <p className="text-xs font-semibold text-slate-700">{po.indent?.indent_no ?? "Not set"}</p>
                          <p className="text-[11px] text-slate-500">{po.catalog?.equipment_name ?? "Not set"}</p>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-700">
                          {formatCurrency(po.total_amount)}
                        </td>
                        <td className="px-3 py-2.5">
                          <button type="button" className="block text-xs font-semibold text-stone-800 hover:underline" onClick={() => downloadSummary(po, hospitalName)}>Download PO summary</button>
                          <DocumentLink path={po.po_document_url} label="View uploaded PO" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {modalTarget ? (
        <UploadPoModal
          preselect={modalTarget === "new" ? null : modalTarget}
          awaiting={awaiting}
          vendors={vendors}
          appUser={appUser}
          onClose={() => setModalTarget(null)}
          onSubmit={async (input) => {
            await onUpload(input);
            setModalTarget(null);
            setFeedback({ tone: "success", message: `${input.po_number} uploaded. The indent now shows PO Uploaded.` });
          }}
        />
      ) : null}
    </>
  );
}

function UploadPoModal({
  preselect,
  awaiting,
  vendors,
  appUser,
  onClose,
  onSubmit,
}: {
  preselect: IndentWithRefs | null;
  awaiting: IndentWithRefs[];
  vendors: VendorRow[];
  appUser: UserRow | null;
  onClose: () => void;
  onSubmit: (input: PurchaseOrderInput) => Promise<void>;
}) {
  const { hospitalId } = useAuth();
  const [form, setForm] = useState({
    indent_id: preselect?.indent_id ?? "",
    vendor_id: "",
    po_number: "",
    po_date: todayIso(),
    total_amount: preselect?.approx_cost ? String(preselect.approx_cost) : "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedIndent = awaiting.find((row) => row.indent_id === form.indent_id) ?? null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!appUser || !hospitalId) {
      setError("No hospital context is available.");
      return;
    }
    if (!form.indent_id) {
      setError("Select the approved indent this PO fulfils.");
      return;
    }
    if (!form.vendor_id) {
      setError("Select the vendor / supplier on the PO.");
      return;
    }
    if (!form.po_number.trim()) {
      setError("PO number is required.");
      return;
    }
    if (!form.total_amount || Number(form.total_amount) <= 0) {
      setError("Enter the total PO amount.");
      return;
    }
    if (!file) {
      setError("Attach the signed purchase order PDF.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const upload = await uploadHospitalDocument({
        hospitalId,
        folder: "purchase_orders",
        file,
        nameHint: form.po_number.trim(),
      });

      await onSubmit({
        indent_id: form.indent_id,
        vendor_id: form.vendor_id,
        po_number: form.po_number.trim(),
        po_date: form.po_date,
        total_amount: Number(form.total_amount),
        po_document_url: upload.path,
      });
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
      title="Upload purchase order"
      description="The PDF is stored privately and the indent moves to PO Uploaded."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="po-form" loading={saving} icon={<FileUp className="size-4" aria-hidden="true" />}>
            Save & upload PO
          </Button>
        </>
      }
    >
      <form id="po-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <Field label="Approved indent" required htmlFor="po-indent">
          <select
            id="po-indent"
            value={form.indent_id}
            onChange={(event) => {
              const indent = awaiting.find((row) => row.indent_id === event.target.value);
              setForm((prev) => ({
                ...prev,
                indent_id: event.target.value,
                vendor_id: indent?.poVendor?.vendor_id ?? prev.vendor_id,
                total_amount: indent?.approx_cost ? String(indent.approx_cost) : prev.total_amount,
              }));
            }}
            className={selectClass}
            required
          >
            <option value="">Select approved indent…</option>
            {awaiting.map((indent) => (
              <option key={indent.indent_id} value={indent.indent_id}>
                {indent.indent_no} · {indent.catalog?.equipment_name ?? "item"} · Qty {indent.quantity}
              </option>
            ))}
          </select>
        </Field>

        {selectedIndent ? (
          <div className="flex flex-wrap gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span>Department: {selectedIndent.department?.dept_name ?? "Not set"}</span>
            <span>· Requester: {selectedIndent.requester?.full_name ?? "Not set"}</span>
            <span>· Estimated: {formatCurrency(selectedIndent.approx_cost)}</span>
          </div>
        ) : null}

        <FormGrid>
          <Field label="Vendor / supplier" required htmlFor="po-vendor">
            <select
              id="po-vendor"
              value={form.vendor_id}
              onChange={(event) => setForm((prev) => ({ ...prev, vendor_id: event.target.value }))}
              className={selectClass}
              required
            >
              <option value="">Select vendor…</option>
              {vendors.map((vendor) => (
                <option key={vendor.vendor_id} value={vendor.vendor_id}>
                  {vendor.vendor_name} · {VENDOR_TYPE_LABELS[vendor.vendor_type]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="PO number" required htmlFor="po-number">
            <TextField rule="order"
              id="po-number"
              value={form.po_number}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, po_number: draft }))}
              className={inputClass}
              placeholder="PO-2026-0002"
              required
            />
          </Field>
          <Field label="PO date" required htmlFor="po-date">
            <DatePicker
              id="po-date"
              value={form.po_date}
              onChange={(date) => setForm((prev) => ({ ...prev, po_date: date }))}
              required
            />
          </Field>
          <Field label="Total amount (₹)" required htmlFor="po-amount">
            <NumericInput
              id="po-amount"
              rule={limits.amount}
              value={form.total_amount}
              onValueChange={value => setForm(prev => ({ ...prev, total_amount: value }))}
              required
            />
          </Field>
        </FormGrid>

        <Field label="Signed PO PDF" required htmlFor="po-file">
          <input
            id="po-file"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-clinical-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-clinical-700"
            required
          />
          {file ? <p className="mt-1 text-[11px] text-slate-500">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p> : null}
        </Field>
      </form>
    </Modal>
  );
}
