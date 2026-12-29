import { TextField } from "@/components/ui/TextField";
import { DatePicker } from "@/components/ui/DatePicker";
import { OPERATIONAL_LABELS } from "@/lib/display";
import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, selectClass, textareaClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { friendlyError } from "@/lib/errors";
import { formatDate, todayIso } from "@/lib/format";
import type { AssetRow, BuildingLocationRow, DepartmentRow, MasterCatalogRow } from "@/types/bmamms";

export function InitiateTransferModal({
  assets,
  departments,
  locations,
  catalogs,
  onClose,
  onSubmit,
}: {
  assets: AssetRow[];
  departments: DepartmentRow[];
  locations: BuildingLocationRow[];
  catalogs: MasterCatalogRow[];
  onClose: () => void;
  onSubmit: (input: {
    assetId: string;
    toDepartmentId: string;
    toLocationId: string | null;
    reason: string | null;
    effectiveDate: string;
  }) => Promise<void>;
}) {
  const [assetId, setAssetId] = useState("");
  const [toDepartmentId, setToDepartmentId] = useState("");
  const [toLocationId, setToLocationId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catalogMap = useMemo(() => new Map(catalogs.map((row) => [row.catalog_id, row])), [catalogs]);
  const departmentMap = useMemo(
    () => new Map(departments.map((row) => [row.department_id, row])),
    [departments],
  );
  const locationMap = useMemo(() => new Map(locations.map((row) => [row.location_id, row])), [locations]);
  const selectedAsset = assets.find((asset) => asset.asset_id === assetId) ?? null;

  const transferableAssets = assets.filter(
    (asset) => asset.operational_status !== "DISPOSED" && asset.operational_status !== "CONDEMNED",
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!assetId) {
      setError("Select the asset being transferred.");
      return;
    }
    if (!toDepartmentId) {
      setError("Select the receiving department.");
      return;
    }
    if (selectedAsset && toDepartmentId === selectedAsset.current_department_id) {
      setError("The receiving department must differ from the current department.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        assetId,
        toDepartmentId,
        toLocationId: toLocationId || null,
        reason: reason.trim() || null,
        effectiveDate,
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
      title="Initiate asset transfer"
      description="Creates a Pending Handover transfer. The permanent asset code stays the same when custody and location change."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="initiate-transfer-form"
            loading={saving}
            icon={<ArrowLeftRight className="size-4" aria-hidden="true" />}
          >
            Initiate transfer
          </Button>
        </>
      }
    >
      <form id="initiate-transfer-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <FormGrid>
          <Field label="Asset" required htmlFor="transfer-asset" className="sm:col-span-2">
            <select
              id="transfer-asset"
              value={assetId}
              onChange={(event) => setAssetId(event.target.value)}
              className={selectClass}
              required
            >
              <option value="">Select asset…</option>
              {transferableAssets.map((asset) => (
                <option key={asset.asset_id} value={asset.asset_id}>
                  {asset.permanent_asset_code} · {catalogMap.get(asset.catalog_id)?.equipment_name ?? "Equipment"} ·{" "}
                  {departmentMap.get(asset.current_department_id)?.dept_name ?? "No dept"}
                </option>
              ))}
            </select>
          </Field>

          {selectedAsset ? (
            <div className="grid gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 sm:col-span-2 sm:grid-cols-3">
              <span>From dept: {departmentMap.get(selectedAsset.current_department_id)?.dept_name ?? "Not set"}</span>
              <span>
                From location:{" "}
                {selectedAsset.current_location_id
                  ? (locationMap.get(selectedAsset.current_location_id)?.room_ward_name ?? "Not set")
                  : "Unassigned"}
              </span>
              <span>Status: {OPERATIONAL_LABELS[selectedAsset.operational_status]}</span>
            </div>
          ) : null}

          <Field label="Receiving department" required htmlFor="transfer-to-dept">
            <select
              id="transfer-to-dept"
              value={toDepartmentId}
              onChange={(event) => setToDepartmentId(event.target.value)}
              className={selectClass}
              required
            >
              <option value="">Select department…</option>
              {departments
                .filter((department) => department.department_id !== selectedAsset?.current_department_id)
                .map((department) => (
                  <option key={department.department_id} value={department.department_id}>
                    {department.dept_name} ({department.dept_code})
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Receiving location" htmlFor="transfer-to-location">
            <select
              id="transfer-to-location"
              value={toLocationId}
              onChange={(event) => setToLocationId(event.target.value)}
              className={selectClass}
            >
              <option value="">Unassigned</option>
              {locations.map((location) => (
                <option key={location.location_id} value={location.location_id}>
                  {[location.building_name, location.floor, location.room_ward_name].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Effective date" required htmlFor="transfer-effective">
            <DatePicker
              id="transfer-effective"
              value={effectiveDate}
              onChange={(date) => setEffectiveDate(date)}
              required
            />
          </Field>
          <Field label="Reason" htmlFor="transfer-reason" className="sm:col-span-2">
            <TextField rule="note" multiline
              id="transfer-reason"
              value={reason}
              onValueChange={(draft) => setReason(draft)}
              className={textareaClass}
              placeholder="Clinical need, ward relocation, replacement…"
            />
          </Field>
        </FormGrid>

        {effectiveDate ? (
          <p className="text-[11px] text-slate-500">
            Effective from {formatDate(effectiveDate)}. The outgoing HOD acknowledges handover, then the receiving HOD
            confirms receipt.
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
