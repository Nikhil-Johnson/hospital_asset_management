import { TextField } from "@/components/ui/TextField";
import { DatePicker } from "@/components/ui/DatePicker";
import { NumericInput } from "@/components/ui/NumericInput";
import { limits } from "@/lib/numbers";
import { useMemo, useState, type FormEvent } from "react";
import { Recycle, ShieldAlert } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass, textareaClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { friendlyError } from "@/lib/errors";
import { todayIso } from "@/lib/format";
import { uploadHospitalDocument } from "@/lib/storage";
import type { DecommissionWithRefs } from "@/hooks/useTransfersData";
import type { AssetRow, MasterCatalogRow } from "@/types/bmamms";

export function InitiateDecommissionModal({
  hospitalId,
  assets,
  catalogs,
  onClose,
  onSubmit,
}: {
  hospitalId: string;
  assets: AssetRow[];
  catalogs: MasterCatalogRow[];
  onClose: () => void;
  onSubmit: (assetId: string, technicalRemarks: string, documentPath: string | null) => Promise<void>;
}) {
  const [assetId, setAssetId] = useState("");
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catalogMap = useMemo(() => new Map(catalogs.map((row) => [row.catalog_id, row])), [catalogs]);
  const condemnable = assets.filter(
    (asset) => asset.operational_status !== "DISPOSED" && asset.operational_status !== "CONDEMNED",
  );
  const selectedAsset = assets.find((asset) => asset.asset_id === assetId) ?? null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!assetId) {
      setError("Select the asset being condemned.");
      return;
    }
    if (remarks.trim().length < 5) {
      setError("Describe the technical reason in at least 5 characters.");
      return;
    }

    setSaving(true);
    try {
      let documentPath: string | null = null;
      if (file) {
        const uploaded = await uploadHospitalDocument({
          hospitalId,
          folder: "condemnations",
          file,
          nameHint: selectedAsset?.permanent_asset_code ?? "condemnation",
        });
        documentPath = uploaded.path;
      }
      await onSubmit(assetId, remarks.trim(), documentPath);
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
      title="Initiate condemnation"
      description="Creates a Pending Approval record. A Hospital Admin or Super Admin must approve before disposal."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="initiate-condemnation-form"
            loading={saving}
            variant="danger"
            icon={<ShieldAlert className="size-4" aria-hidden="true" />}
          >
            Submit for approval
          </Button>
        </>
      }
    >
      <form id="initiate-condemnation-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <Field label="Asset" required htmlFor="condemn-asset">
          <select
            id="condemn-asset"
            value={assetId}
            onChange={(event) => setAssetId(event.target.value)}
            className={selectClass}
            required
          >
            <option value="">Select asset…</option>
            {condemnable.map((asset) => (
              <option key={asset.asset_id} value={asset.asset_id}>
                {asset.permanent_asset_code} · {catalogMap.get(asset.catalog_id)?.equipment_name ?? "Equipment"}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Technical reason"
          required
          htmlFor="condemn-reason"
          hint={
            selectedAsset
              ? `The reason includes the asset code ${selectedAsset.permanent_asset_code} and your remarks.`
              : "Stored in the reason column prefixed with the asset code."
          }
        >
          <TextField rule="description" multiline
            id="condemn-reason"
            value={remarks}
            onValueChange={(draft) => setRemarks(draft)}
            className={textareaClass}
            placeholder="Beyond economical repair, obsolete, spare parts unavailable…"
            required
          />
        </Field>
        <Field
          label="Condemnation document (PDF / image)"
          htmlFor="condemn-doc"
          hint="Optional. Stored privately for your hospital."
        >
          <input
            id="condemn-doc"
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className={inputClass}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function DisposeModal({
  record,
  onClose,
  onSubmit,
}: {
  record: DecommissionWithRefs;
  onClose: () => void;
  onSubmit: (input: { method: string; date: string; scrapValue: number | null }) => Promise<void>;
}) {
  const [method, setMethod] = useState("");
  const [date, setDate] = useState(todayIso());
  const [scrapValue, setScrapValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!method.trim()) {
      setError("Enter the disposal method.");
      return;
    }
    if (!date) {
      setError("Enter the disposal date.");
      return;
    }
    if (scrapValue && Number(scrapValue) < 0) {
      setError("Salvage value cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        method: method.trim(),
        date,
        scrapValue: scrapValue ? Number(scrapValue) : null,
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
      title="Log final disposal"
      description={`${record.asset?.permanent_asset_code ?? "Asset"} will be marked DISPOSED.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="dispose-asset-form"
            loading={saving}
            variant="danger"
            icon={<Recycle className="size-4" aria-hidden="true" />}
          >
            Confirm disposal
          </Button>
        </>
      }
    >
      <form id="dispose-asset-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <FormGrid>
          <Field label="Disposal method" required htmlFor="dispose-method" className="sm:col-span-2">
            <TextField rule="name"
              id="dispose-method"
              value={method}
              onValueChange={(draft) => setMethod(draft)}
              className={inputClass}
              placeholder="e.g. E-waste auction / scrap dealer / donated to training"
              required
            />
          </Field>
          <Field label="Disposal date" required htmlFor="dispose-date">
            <DatePicker
              id="dispose-date"
              value={date}
              max={todayIso()}
              onChange={(date) => setDate(date)}
              required
            />
          </Field>
          <Field label="Salvage value realised (₹)" htmlFor="dispose-value">
            <NumericInput
              id="dispose-value"
              rule={limits.salvage}
              value={scrapValue}
              onValueChange={setScrapValue}
              placeholder="e.g. 5000"
            />
          </Field>
        </FormGrid>
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
          This is permanent: the asset record is retained, its status becomes Disposed and the condemnation record closes.
          The asset is never hard-deleted.
        </p>
      </form>
    </Modal>
  );
}
