import { TextField } from "@/components/ui/TextField";
import { NumericInput } from "@/components/ui/NumericInput";
import { limits } from "@/lib/numbers";
import { useState, type FormEvent } from "react";
import { Boxes, PackagePlus } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { friendlyError } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import type { AddSpareInput } from "@/hooks/useSparesData";
import type { MasterCatalogRow, SpareRow } from "@/types/bmamms";

export function AddSpareModal({
  catalogs,
  onClose,
  onSubmit,
}: {
  catalogs: MasterCatalogRow[];
  onClose: () => void;
  onSubmit: (input: AddSpareInput) => Promise<void>;
}) {
  const [spareCode, setSpareCode] = useState("");
  const [spareName, setSpareName] = useState("");
  const [catalogTouched, setCatalogTouched] = useState(false);
  const [catalogId, setCatalogId] = useState("");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [unitCost, setUnitCost] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!spareCode.trim() || !spareName.trim()) {
      setError("Spare code and name are required.");
      return;
    }
    if (!Number.isFinite(Number(reorderLevel)) || Number(reorderLevel) < 0) {
      setError("Reorder level must be zero or more.");
      return;
    }
    if (!catalogId || Number(unitCost) <= 0) {
      setError("Select a catalogue item and enter a positive unit cost.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        spareCode,
        spareName,
        compatibleCatalogId: catalogId,
        reorderLevel: Number(reorderLevel),
        unitCost: Number(unitCost),
      });
      onClose();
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
      title="Add spare part"
      description="Creates the SKU at zero stock. Use Record stock receipt to add the opening quantity."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-spare-form"
            loading={saving}
            icon={<PackagePlus className="size-4" aria-hidden="true" />}
          >
            Add spare
          </Button>
        </>
      }
    >
      <form id="add-spare-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <FormGrid>
          <Field label="Spare code" required htmlFor="spare-code" hint="Unique, e.g. SP-ECG-LEAD-3.">
            <TextField rule="spareCode"
              id="spare-code"
              value={spareCode}
              onValueChange={(draft) => setSpareCode(draft)}
              className={inputClass}
              placeholder="SP-…"
              required
            />
          </Field>
          <Field label="Spare name" required htmlFor="spare-name">
            <TextField rule="name"
              id="spare-name"
              value={spareName}
              onValueChange={(draft) => setSpareName(draft)}
              className={inputClass}
              placeholder="e.g. ECG lead set (3-lead)"
              required
            />
          </Field>
          <Field label="Compatible catalogue item" required htmlFor="spare-catalog"
            error={catalogTouched && !catalogId ? "Select a compatible catalogue item." : null} className="sm:col-span-2">
            <select
              required
              id="spare-catalog"
              onInvalid={() => setCatalogTouched(true)}
              onBlur={() => setCatalogTouched(true)}
              value={catalogId}
              onChange={(event) => setCatalogId(event.target.value)}
              className={inputClass}
            >
              <option value="">Select a catalogue item</option>
              {catalogs.map((catalog) => (
                <option key={catalog.catalog_id} value={catalog.catalog_id}>
                  {catalog.equipment_name}
                  {catalog.model_no ? ` · ${catalog.model_no}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit of measure" required htmlFor="spare-unit">
            <input id="spare-unit" value="Piece" required readOnly className={inputClass} />
          </Field>
          <Field label="Reorder level" required htmlFor="spare-reorder" hint="Alert when stock reaches this level.">
            <NumericInput
              id="spare-reorder"
              rule={limits.reorder}
              value={reorderLevel}
              onValueChange={setReorderLevel}
              required
            />
          </Field>
          <Field label="Unit cost (₹)" required htmlFor="spare-cost">
            <NumericInput
              required
              id="spare-cost"
              rule={limits.unitCost}
              value={unitCost}
              onValueChange={setUnitCost}
              placeholder="e.g. 1200"
            />
          </Field>
        </FormGrid>
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          Opening stock is zero. Record all movements in the stock ledger.
        </p>
      </form>
    </Modal>
  );
}

export function StockMovementModal({
  spare,
  mode,
  onClose,
  onSubmit,
}: {
  spare: SpareRow;
  mode: "IN" | "ADJUST";
  onClose: () => void;
  onSubmit: (quantity: number, remarks: string | null) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState(mode === "IN" ? "1" : "");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdjustment = mode === "ADJUST";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const value = Number(quantity);
    if (!Number.isInteger(value) || value === 0 || (!isAdjustment && value < 0)) {
      setError(
        isAdjustment
          ? "Adjustment must be a whole number other than zero (use negative to reduce)."
          : "Quantity must be a whole number above zero.",
      );
      return;
    }
    if (isAdjustment && !remarks.trim()) {
      setError("An adjustment needs a reason in remarks.");
      return;
    }
    if (spare.current_stock + value > 2_147_483_647) {
      setError("The resulting stock would exceed the inventory limit.");
      return;
    }
    if (isAdjustment && spare.current_stock + value < 0) {
      setError(`This adjustment would take stock below zero (current stock ${spare.current_stock}).`);
      return;
    }

    setSaving(true);
    try {
      await onSubmit(value, remarks.trim() || null);
      onClose();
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
      title={isAdjustment ? "Record stock adjustment" : "Record stock receipt"}
      description={`${spare.spare_code} · ${spare.spare_name} · current stock ${spare.current_stock}, reorder at ${spare.reorder_level}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="stock-movement-form"
            loading={saving}
            variant={isAdjustment ? "secondary" : "success"}
            icon={<Boxes className="size-4" aria-hidden="true" />}
          >
            {isAdjustment ? "Save adjustment" : "Add stock"}
          </Button>
        </>
      }
    >
      <form id="stock-movement-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <Field
          label={isAdjustment ? "Signed quantity" : "Quantity received"}
          required
          htmlFor="stock-quantity"
          hint={
            isAdjustment
              ? "Positive adds stock, negative removes it. Cannot take stock below zero."
              : `Stock after receipt: ${spare.current_stock + (Number(quantity) || 0)}`
          }
        >
          <NumericInput
            id="stock-quantity"
            rule={isAdjustment ? limits.adjustment : limits.stock}
            value={quantity}
            onValueChange={setQuantity}
            placeholder={isAdjustment ? "e.g. -2" : "e.g. 20"}
            required
          />
        </Field>
        <Field
          label="Remarks"
          required={isAdjustment}
          htmlFor="stock-remarks"
          hint={isAdjustment ? "Reason for the adjustment (audit trail)." : "Optional supplier / invoice reference."}
        >
          <TextField rule="note" required={isAdjustment}
            id="stock-remarks"
            value={remarks}
            onValueChange={(draft) => setRemarks(draft)}
            className={inputClass}
            placeholder={isAdjustment ? "e.g. Damaged in storage" : "e.g. PO-2026-0001 receipt"}
          />
        </Field>
        {spare.unit_cost ? (
          <p className="text-[11px] text-slate-500">
            Value of this movement: {formatCurrency(Number(quantity || 0) * spare.unit_cost)}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
