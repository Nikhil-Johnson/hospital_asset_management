import { TextField } from "@/components/ui/TextField";
import { DatePicker } from "@/components/ui/DatePicker";
import { NumericInput } from "@/components/ui/NumericInput";
import { limits } from "@/lib/numbers";
import { useMemo, useState, type FormEvent } from "react";
import { Activity, Info } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, selectClass, textareaClass } from "@/components/ui/Form";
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
  const [metric, setMetric] = useState("hours");
  const [usage, setUsage] = useState("");
  const isHours = metric === "hours";
  const [remarks, setRemarks] = useState("");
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
    const value = Number(usage);
    if (!Number.isFinite(value) || value <= 0 || (isHours ? value > 24 : !Number.isInteger(value))) {
      setError(isHours ? "Enter 0.1 to 24 hours." : "Enter 1 to 1,000 cases or scans.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        assetId,
        logDate,
        shift,
        operatingHours: isHours ? value : null,
        casesOrScans: isHours ? null : value,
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
      description="One row per asset, date and shift."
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
            <DatePicker
              id="util-date"
              value={logDate}
              max={todayIso()}
              onChange={(date) => setLogDate(date)}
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
          <Field label="Usage metric" required htmlFor="util-metric">
            <select
              id="util-metric"
              className={selectClass}
              value={metric}
              onChange={(event) => {
                setMetric(event.target.value);
                setUsage("");
                setError(null);
              }}
            >
              <option value="hours">Operating hours</option>
              <option value="cases">Cases / scans</option>
            </select>
          </Field>
          <Field label={isHours ? "Operating hours" : "Cases / scans"} required htmlFor="util-usage">
            <NumericInput
              id="util-usage"
              rule={isHours ? limits.hours : limits.cases}
              value={usage}
              onValueChange={setUsage}
              placeholder={isHours ? "e.g. 6.5" : "e.g. 12"}
              required
            />
          </Field>
          <Field label="Remarks" htmlFor="util-remarks" className="sm:col-span-2">
            <TextField rule="note" multiline
              id="util-remarks"
              value={remarks}
              onValueChange={(draft) => setRemarks(draft)}
              className={textareaClass}
              placeholder="Downtime reason, throughput observation, shift handover note…"
            />
          </Field>
        </FormGrid>

        <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          <Info className="mt-0.5 size-3.5 shrink-0 text-clinical-600" aria-hidden="true" />
          <span>
            Only one log per asset, date and shift is allowed. The department is taken from the asset's
            current custodian department.
          </span>
        </div>
      </form>
    </Modal>
  );
}
