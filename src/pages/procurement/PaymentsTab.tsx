import { TextField } from "@/components/ui/TextField";
import { DatePicker } from "@/components/ui/DatePicker";
import { formatCount } from "@/lib/display";
import { NumericInput } from "@/components/ui/NumericInput";
import { limits } from "@/lib/numbers";
import { useMemo, useState, type FormEvent } from "react";
import { Banknote, Plus, Receipt, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { PAYMENT_LABELS, PAYMENT_TONES } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { formatCurrency, formatDate, todayIso } from "@/lib/format";
import type {
  AssetOption,
  AssetPaymentWithRefs,
  PaymentBatchInput,
  PurchaseOrderWithRefs,
} from "@/hooks/useProcurementData";
import type { PaymentStatus } from "@/types/bmamms";

const PAYMENT_STATUSES: PaymentStatus[] = ["PENDING", "PARTIALLY_PAID", "FULLY_PAID"];
const PAYMENT_MODES = ["NEFT", "RTGS", "Cheque", "Demand draft", "Cash", "UPI", "Other"];
const MILESTONE_SUGGESTIONS = ["Advance", "Delivery", "Final Settlement", "Retention", "Installation"];

type DraftMilestone = {
  label: string;
  amount: string;
  date: string;
  mode: string;
  reference: string;
  status: PaymentStatus;
};

export function PaymentsTab({
  payments,
  purchaseOrders,
  assets,
  onRecord,
}: {
  payments: AssetPaymentWithRefs[];
  purchaseOrders: PurchaseOrderWithRefs[];
  assets: AssetOption[];
  onRecord: (input: PaymentBatchInput) => Promise<void>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const totals = useMemo(() => {
    const paid = payments.reduce((sum, row) => sum + row.amount_paid, 0);
    const fullyPaid = payments.filter((row) => row.payment_status === "FULLY_PAID").length;
    const pending = payments.filter((row) => row.payment_status === "PENDING").length;
    return { paid, fullyPaid, pending };
  }, [payments]);

  return (
    <>
      <Card>
        <CardHeader
          title="Asset payment milestones"
          description="Per-milestone payment rows linked to a purchase order and, optionally, the registered asset."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                icon={<Plus className="size-3.5" aria-hidden="true" />}
                onClick={() => setModalOpen(true)}
                disabled={purchaseOrders.length === 0}
              >
                Log payment
              </Button>
            </div>
          }
        />
        <CardBody className="space-y-3">
          {feedback ? (
            <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
              {feedback.message}
            </Banner>
          ) : null}

          {purchaseOrders.length === 0 ? (
            <Banner tone="info">
              No purchase orders exist yet. Milestones can only be recorded against a PO uploaded by the purchase
              department.
            </Banner>
          ) : null}

          <p className="text-[13px] text-stone-500 tabular-nums">There {payments.length === 1 ? "is" : "are"} {formatCount(payments.length, "payment")}.</p>
          {payments.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No payment milestones recorded"
              description="Record an advance, delivery or final settlement against a purchase order."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Payment date</th>
                    <th className="px-3 py-2.5">PO / indent</th>
                    <th className="px-3 py-2.5">Milestone</th>
                    <th className="px-3 py-2.5">Asset</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-3 py-2.5">Mode / reference</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((payment) => (
                    <tr key={payment.payment_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-xs text-slate-600">{formatDate(payment.payment_date)}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono text-xs font-semibold text-slate-800">
                          {payment.po?.po_number ?? "PO removed"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {purchaseOrders.find((po) => po.po_id === payment.po_id)?.indent?.indent_no ?? "Not set"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs font-semibold text-slate-700">
                        {payment.milestone_label ?? "Not set"}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                        {payment.asset?.permanent_asset_code ?? "Not set"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                        {formatCurrency(payment.amount_paid)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        <p>{payment.payment_mode ?? "Not set"}</p>
                        <p className="font-mono text-[10px] text-slate-500">{payment.reference_no ?? "No reference"}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge status tone={PAYMENT_TONES[payment.payment_status]}>
                          {PAYMENT_LABELS[payment.payment_status]}
                        </Badge>
                        <p className="mt-1 text-[10px] text-slate-500">
                          {payment.recorder?.full_name ?? "Unknown user"}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50">
                  <tr>
                    <td colSpan={4} className="px-3 py-2 text-right text-xs font-semibold text-slate-600">
                      Total recorded
                    </td>
                    <td className="px-3 py-2 text-right text-sm font-bold text-slate-900">
                      {formatCurrency(totals.paid)}
                    </td>
                    <td colSpan={2} className="px-3 py-2 text-[11px] text-slate-500">
                      {totals.fullyPaid} fully paid · {totals.pending} pending
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {modalOpen ? (
        <PaymentModal
          purchaseOrders={purchaseOrders}
          assets={assets}
          payments={payments}
          onClose={() => setModalOpen(false)}
          onSubmit={async (input) => {
            await onRecord(input);
            setModalOpen(false);
            setFeedback({ tone: "success", message: `${formatCount(input.milestones.length, "payment milestone")} recorded.` });
          }}
        />
      ) : null}
    </>
  );
}

function PaymentModal({
  purchaseOrders,
  assets,
  payments,
  onClose,
  onSubmit,
}: {
  purchaseOrders: PurchaseOrderWithRefs[];
  assets: AssetOption[];
  payments: AssetPaymentWithRefs[];
  onClose: () => void;
  onSubmit: (input: PaymentBatchInput) => Promise<void>;
}) {
  const [poId, setPoId] = useState(purchaseOrders[0]?.po_id ?? "");
  const [assetId, setAssetId] = useState("");
  const [milestones, setMilestones] = useState<DraftMilestone[]>([
    { label: "Advance", amount: "", date: todayIso(), mode: "NEFT", reference: "", status: "PENDING" },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedPo = purchaseOrders.find((po) => po.po_id === poId) ?? null;
  const poAssets = useMemo(
    () => assets.filter((asset) => asset.po_id === poId),
    [assets, poId],
  );
  const alreadyPaid = useMemo(
    () => payments.filter((row) => row.po_id === poId).reduce((sum, row) => sum + row.amount_paid, 0),
    [payments, poId],
  );

  function updateMilestone(index: number, patch: Partial<DraftMilestone>) {
    setMilestones((prev) => prev.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!poId) {
      setError("Select the purchase order being paid.");
      return;
    }
    if (milestones.length === 0) {
      setError("Add at least one payment milestone.");
      return;
    }
    for (const [index, milestone] of milestones.entries()) {
      if (!milestone.amount || Number(milestone.amount) <= 0) {
        setError(`Milestone ${index + 1}: enter an amount greater than zero.`);
        return;
      }
      if (!milestone.date) {
        setError(`Milestone ${index + 1}: a payment date is required.`);
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        po_id: poId,
        milestones: milestones.map((milestone) => ({
          milestone_label: milestone.label,
          amount_paid: Number(milestone.amount),
          payment_date: milestone.date,
          payment_mode: milestone.mode || null,
          reference_no: milestone.reference.trim() || null,
          payment_status: milestone.status,
          asset_id: assetId || null,
        })),
      });
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setSaving(false);
    }
  }

  const draftTotal = milestones.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  return (
    <Modal
      open
      onClose={onClose}
      title="Log payment milestones"
      description="Each milestone is recorded separately. Add several installments in a single submission."
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="payment-form" loading={saving} icon={<Banknote className="size-4" aria-hidden="true" />}>
            Record {milestones.length > 1 ? `${milestones.length} milestones` : "milestone"}
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <FormGrid>
          <Field label="Purchase order" required htmlFor="payment-po">
            <select
              id="payment-po"
              value={poId}
              onChange={(event) => {
                setPoId(event.target.value);
                setAssetId("");
              }}
              className={selectClass}
              required
            >
              <option value="">Select PO…</option>
              {purchaseOrders.map((po) => (
                <option key={po.po_id} value={po.po_id}>
                  {po.po_number} · {po.catalog?.equipment_name ?? "item"} · {formatCurrency(po.total_amount)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Asset (optional)"
            htmlFor="payment-asset"
            hint={
              selectedPo
                ? `${formatCount(poAssets.length, "registered asset")} linked to this PO.`
                : "Registering assets against the PO enables per-asset tracking."
            }
          >
            <select
              id="payment-asset"
              value={assetId}
              onChange={(event) => setAssetId(event.target.value)}
              className={selectClass}
              disabled={!selectedPo || poAssets.length === 0}
            >
              <option value="">Unallocated to a single asset</option>
              {poAssets.map((asset) => (
                <option key={asset.asset_id} value={asset.asset_id}>
                  {asset.permanent_asset_code}
                  {asset.serial_number ? ` · ${asset.serial_number}` : ""}
                </option>
              ))}
            </select>
          </Field>
        </FormGrid>

        {selectedPo ? (
          <div className="grid gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 sm:grid-cols-3">
            <span>PO total: <strong className="text-slate-800">{formatCurrency(selectedPo.total_amount)}</strong></span>
            <span>Already recorded: <strong className="text-slate-800">{formatCurrency(alreadyPaid)}</strong></span>
            <span>This submission: <strong className="text-slate-800">{formatCurrency(draftTotal)}</strong></span>
          </div>
        ) : null}

        {selectedPo && Math.round((alreadyPaid + draftTotal) * 100) > Math.round(selectedPo.total_amount * 100) && (
          <Banner tone="warning">Recorded and proposed payments exceed the purchase order by {formatCurrency(alreadyPaid + draftTotal - selectedPo.total_amount)}.</Banner>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Milestones</h3>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<Plus className="size-3.5" aria-hidden="true" />}
              onClick={() =>
                setMilestones((prev) => [
                  ...prev,
                  { label: "Delivery", amount: "", date: todayIso(), mode: "NEFT", reference: "", status: "PENDING" },
                ])
              }
            >
              Add milestone
            </Button>
          </div>

          {milestones.map((milestone, index) => (
            <div key={index} className="rounded-xl border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-500">Milestone {index + 1}</p>
                {milestones.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setMilestones((prev) => prev.filter((_, rowIndex) => rowIndex !== index))}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Remove milestone ${index + 1}`}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Label" required htmlFor={`milestone-label-${index}`}>
                  <TextField rule="person" required
                    id={`milestone-label-${index}`}
                    list="milestone-suggestions"
                    value={milestone.label}
                    onValueChange={(draft) => updateMilestone(index, { label: draft })}
                    className={inputClass}
                    placeholder="Advance / Delivery / Final settlement"
                  />
                </Field>
                <Field label="Amount (₹)" required htmlFor={`milestone-amount-${index}`}>
                  <NumericInput
                    id={`milestone-amount-${index}`}
                    rule={limits.amount}
                    value={milestone.amount}
                    onValueChange={value => updateMilestone(index, { amount: value })}
                    required
                  />
                </Field>
                <Field label="Payment date" required htmlFor={`milestone-date-${index}`}>
                  <DatePicker
                    id={`milestone-date-${index}`}
                    value={milestone.date}
                    onChange={(date) => updateMilestone(index, { date: date })}
                    required
                  />
                </Field>
                <Field label="Mode" htmlFor={`milestone-mode-${index}`}>
                  <select
                    id={`milestone-mode-${index}`}
                    value={milestone.mode}
                    onChange={(event) => updateMilestone(index, { mode: event.target.value })}
                    className={selectClass}
                  >
                    {PAYMENT_MODES.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Reference no." htmlFor={`milestone-ref-${index}`}>
                  <TextField rule="identifier"
                    id={`milestone-ref-${index}`}
                    value={milestone.reference}
                    onValueChange={(draft) => updateMilestone(index, { reference: draft })}
                    className={inputClass}
                    placeholder="UTR / cheque no."
                  />
                </Field>
                <Field label="Status" htmlFor={`milestone-status-${index}`}>
                  <select
                    id={`milestone-status-${index}`}
                    value={milestone.status}
                    onChange={(event) =>
                      updateMilestone(index, { status: event.target.value as PaymentStatus })
                    }
                    className={selectClass}
                  >
                    {PAYMENT_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {PAYMENT_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>
          ))}
          <datalist id="milestone-suggestions">
            {MILESTONE_SUGGESTIONS.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        </div>
      </form>
    </Modal>
  );
}
