import { useMemo, useState, type FormEvent } from "react";
import { Activity, Info } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass, textareaClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { SHIFT_LABELS } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { todayIso } from "@/lib/format";
import type { LogShiftInput } from "@/hooks/useUtilizationData";
import type { AssetRow, MasterCatalogRow, ShiftName } from "@/types/bmamms";

const SHIFTS: ShiftName[] = ["MORNING", "EVENING", "NIGHT", "FULL_DAY"];

export function LogShiftModal({
  assets,
  catalogs,
  onClose,
  onSubmit,
}: {
  assets: AssetRow[];
  catalogs: MasterCatalogRow[];
  onClose: () => void;
  onSubmit: (input: LogShiftInput) => Promise<void>;
}) {
  const [assetId, setAssetId] = useState("");
  const [logDate, setLogDate] = useState(todayIso());
  const [shift, setShift] = useState<ShiftName>("MORNING");
  const [operatingHours, setOperatingHours] = useState("");
  const [casesOrScans, setCasesOrScans] = useState("0");
  const [remarks, setRemarks] = useState("");
  const [noPatientData, setNoPatientData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catalogMap = useMemo(() => new Map(catalogs.map((row) => [row.catalog_id, row])), [catalogs]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!assetId) {
      setError("Select the machine being logged.");
      return;
    }
    if (!logDate) {
      setError("Enter the log date.");
      return;
    }
    if (!noPatientData) {
      setError("Confirm the log contains no patient identifiers before saving.");
      return;
    }
    const hours = operatingHours === "" ? null : Number(operatingHours);
    if (hours !== null && (Number.isNaN(hours) || hours < 0 || hours > 24)) {
      setError("Operating hours must be between 0 and 24.");
      return;
    }
    const cases = Number(casesOrScans);
    if (!Number.isInteger(cases) || cases < 0) {
      setError("Cases / scans must be a whole number of zero or more.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        assetId,
        logDate,
        shift,
        operatingHours: hours,
        casesOrScans: cases,
        remarks: remarks.trim() || null,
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
      title="Log shift utilisation"
      description="One row per asset, date and shift. No patient identifiers are allowed in this table."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="log-shift-form"
            loading={saving}
            disabled={!noPatientData}
            icon={<Activity className="size-4" aria-hidden="true" />}
          >
            Save utilisation log
          </Button>
        </>
      }
    >
      <form id="log-shift-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <FormGrid>
          <Field label="Asset" required htmlFor="util-asset" className="sm:col-span-2">
            <select
              id="util-asset"
              value={assetId}
              onChange={(event) => setAssetId(event.target.value)}
              className={selectClass}
              required
            >
              <option value="">Select machine…</option>
              {assets.map((asset) => (
                <option key={asset.asset_id} value={asset.asset_id}>
                  {asset.permanent_asset_code} · {catalogMap.get(asset.catalog_id)?.equipment_name ?? "Equipment"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Log date" required htmlFor="util-date">
            <input
              id="util-date"
              type="date"
              value={logDate}
              max={todayIso()}
              onChange={(event) => setLogDate(event.target.value)}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Shift" required htmlFor="util-shift">
            <select
              id="util-shift"
              value={shift}
              onChange={(event) => setShift(event.target.value as ShiftName)}
              className={selectClass}
            >
              {SHIFTS.map((option) => (
                <option key={option} value={option}>
                  {SHIFT_LABELS[option]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Operating hours" htmlFor="util-hours" hint="0–24 hours; leave blank if unknown.">
            <input
              id="util-hours"
              type="number"
              min={0}
              max={24}
              step="0.5"
              value={operatingHours}
              onChange={(event) => setOperatingHours(event.target.value)}
              className={inputClass}
              placeholder="e.g. 6.5"
            />
          </Field>
          <Field label="Cases / scans" required htmlFor="util-cases" hint="Count only — no patient identifiers.">
            <input
              id="util-cases"
              type="number"
              min={0}
              step={1}
              value={casesOrScans}
              onChange={(event) => setCasesOrScans(event.target.value)}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Remarks" htmlFor="util-remarks" className="sm:col-span-2">
            <textarea
              id="util-remarks"
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              className={textareaClass}
              placeholder="Downtime reason, throughput observation, shift handover note…"
            />
          </Field>
        </FormGrid>

        <label className="flex items-start gap-2 rounded-lg border border-clinical-200 bg-clinical-50 px-3 py-2 text-sm text-clinical-900">
          <input
            type="checkbox"
            checked={noPatientData}
            onChange={(event) => setNoPatientData(event.target.checked)}
            className="mt-0.5 size-4 rounded border-clinical-300 text-clinical-600"
          />
          <span>
            <strong>No patient identifiers.</strong> I confirm this log contains only machine utilisation and aggregate
            counts — no names, UHIDs, dates of birth or clinical findings.
          </span>
        </label>

        <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          <Info className="mt-0.5 size-3.5 shrink-0 text-clinical-600" aria-hidden="true" />
          <span>
            The unique key on (asset, log_date, shift) rejects duplicates. The department is taken from the asset's
            current custodian department.
          </span>
        </div>
      </form>
    </Modal>
  );
}
