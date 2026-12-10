import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Gauge, Info } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { friendlyError } from "@/lib/errors";
import { addMonthsIso, todayIso } from "@/lib/format";
import { uploadHospitalDocument } from "@/lib/storage";
import type { AssetRow, MasterCatalogRow, VendorRow } from "@/types/bmamms";

export type RecordCalibrationFormInput = {
  assetId: string;
  agencyId: string | null;
  calibratedDate: string;
  nextDueDate: string | null;
  certificateNo: string | null;
  certificatePath: string | null;
};

export function RecordCalibrationModal({
  hospitalId,
  assets,
  catalogs,
  agencies,
  onClose,
  onSubmit,
}: {
  hospitalId: string;
  assets: AssetRow[];
  catalogs: MasterCatalogRow[];
  agencies: VendorRow[];
  onClose: () => void;
  onSubmit: (input: RecordCalibrationFormInput) => Promise<void>;
}) {
  const [assetId, setAssetId] = useState("");
  const [agencyId, setAgencyId] = useState("");
  const [calibratedDate, setCalibratedDate] = useState(todayIso());
  const [certificateNo, setCertificateNo] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catalogMap = useMemo(() => new Map(catalogs.map((row) => [row.catalog_id, row])), [catalogs]);
  const selectedAsset = assets.find((asset) => asset.asset_id === assetId) ?? null;
  const cycleMonths = selectedAsset?.calibration_cycle_months ?? 12;
  const nextDueDate = useMemo(
    () => (calibratedDate ? addMonthsIso(calibratedDate, cycleMonths) : ""),
    [calibratedDate, cycleMonths],
  );

  useEffect(() => {
    if (selectedAsset?.vendor_id && agencies.some((agency) => agency.vendor_id === selectedAsset.vendor_id)) {
      setAgencyId(selectedAsset.vendor_id);
    }
  }, [agencies, selectedAsset]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!assetId) {
      setError("Select the asset that was calibrated.");
      return;
    }
    if (!calibratedDate) {
      setError("Enter the calibration date.");
      return;
    }

    setSaving(true);
    try {
      let certificatePath: string | null = null;
      if (file) {
        const uploaded = await uploadHospitalDocument({
          hospitalId,
          folder: "calibrations",
          file,
          nameHint: `${selectedAsset?.permanent_asset_code ?? "calibration"}-${certificateNo || "certificate"}`,
        });
        certificatePath = uploaded.path;
      }

      await onSubmit({
        assetId,
        agencyId: agencyId || null,
        calibratedDate,
        nextDueDate: nextDueDate || null,
        certificateNo: certificateNo.trim() || null,
        certificatePath,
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
      title="Record calibration"
      description="Stores the certificate and computes the next due date from the asset's calibration cycle."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="record-calibration-form"
            loading={saving}
            icon={<Gauge className="size-4" aria-hidden="true" />}
          >
            Save calibration
          </Button>
        </>
      }
    >
      <form id="record-calibration-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <FormGrid>
          <Field label="Asset" required htmlFor="cal-asset" className="sm:col-span-2">
            <select
              id="cal-asset"
              value={assetId}
              onChange={(event) => setAssetId(event.target.value)}
              className={selectClass}
              required
            >
              <option value="">Select asset…</option>
              {assets.map((asset) => (
                <option key={asset.asset_id} value={asset.asset_id}>
                  {asset.permanent_asset_code} · {catalogMap.get(asset.catalog_id)?.equipment_name ?? "Equipment"}
                  {asset.calibration_required
                    ? ` · every ${asset.calibration_cycle_months ?? 12} months`
                    : " · calibration not flagged"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Calibration lab" htmlFor="cal-agency" hint="Vendors with vendor_type = CALIBRATION_LAB.">
            <select
              id="cal-agency"
              value={agencyId}
              onChange={(event) => setAgencyId(event.target.value)}
              className={selectClass}
            >
              <option value="">Not recorded</option>
              {agencies.map((agency) => (
                <option key={agency.vendor_id} value={agency.vendor_id}>
                  {agency.vendor_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Calibrated date" required htmlFor="cal-date">
            <input
              id="cal-date"
              type="date"
              value={calibratedDate}
              max={todayIso()}
              onChange={(event) => setCalibratedDate(event.target.value)}
              className={inputClass}
              required
            />
          </Field>
          <Field
            label="Next due date"
            htmlFor="cal-next"
            hint={`Auto-calculated: calibrated date + ${cycleMonths} months.`}
          >
            <input id="cal-next" value={nextDueDate || "—"} className={inputClass} readOnly disabled />
          </Field>
          <Field label="Certificate number" htmlFor="cal-cert-no">
            <input
              id="cal-cert-no"
              value={certificateNo}
              onChange={(event) => setCertificateNo(event.target.value)}
              className={inputClass}
              placeholder="e.g. CAL-GMCH-2026-0915"
            />
          </Field>
          <Field
            label="Certificate PDF / image"
            htmlFor="cal-cert-file"
            className="sm:col-span-2"
            hint="Optional. Stored under {hospital_id}/calibrations/ and opened through a signed URL."
          >
            <input
              id="cal-cert-file"
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className={inputClass}
            />
          </Field>
        </FormGrid>

        <div className="flex items-start gap-2 rounded-lg bg-clinical-50 px-3 py-2 text-[11px] leading-relaxed text-clinical-800">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            The saved status is one of <code className="rounded bg-white/70 px-1">VALID</code>,{" "}
            <code className="rounded bg-white/70 px-1">DUE_SOON</code> or{" "}
            <code className="rounded bg-white/70 px-1">OVERDUE</code>, derived from{" "}
            <code className="rounded bg-white/70 px-1">next_due_date</code>. The UI adds SCHEDULED / DUE buckets on top.
          </span>
        </div>
      </form>
    </Modal>
  );
}
