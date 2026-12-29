import { TextField } from "@/components/ui/TextField";
import { useMemo, useState, type FormEvent } from "react";
import { Info, Wrench } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass, textareaClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { friendlyError } from "@/lib/errors";
import { OPERATIONAL_LABELS, TICKET_PRIORITY_LABELS } from "@/lib/display";
import type { AssetRow, MasterCatalogRow, TicketPriority } from "@/types/bmamms";

const PRIORITIES: TicketPriority[] = ["CRITICAL", "HIGH", "NORMAL"];

export function CreateServiceCallModal({
  assets,
  catalogs,
  onClose,
  onSubmit,
}: {
  assets: AssetRow[];
  catalogs: MasterCatalogRow[];
  onClose: () => void;
  onSubmit: (input: { assetId: string; priority: TicketPriority; faultDescription: string }) => Promise<void>;
}) {
  const [assetId, setAssetId] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("NORMAL");
  const [faultDescription, setFaultDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catalogMap = useMemo(() => new Map(catalogs.map((row) => [row.catalog_id, row])), [catalogs]);
  const selectedAsset = assets.find((asset) => asset.asset_id === assetId) ?? null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!assetId) {
      setError("Select the asset that needs a service call.");
      return;
    }
    if (faultDescription.trim().length < 5) {
      setError("Describe the fault in at least 5 characters.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({ assetId, priority, faultDescription: faultDescription.trim() });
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
      title="Create breakdown service call"
      description="Raises an Open ticket, generates the next BT number and sets the asset to Under Maintenance."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-service-call-form"
            loading={saving}
            icon={<Wrench className="size-4" aria-hidden="true" />}
          >
            Create service call
          </Button>
        </>
      }
    >
      <form id="create-service-call-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <FormGrid>
          <Field label="Asset" required htmlFor="ticket-asset" className="sm:col-span-2">
            <select
              id="ticket-asset"
              value={assetId}
              onChange={(event) => setAssetId(event.target.value)}
              className={selectClass}
              required
            >
              <option value="">Select department asset…</option>
              {assets.map((asset) => (
                <option key={asset.asset_id} value={asset.asset_id}>
                  {asset.permanent_asset_code} · {catalogMap.get(asset.catalog_id)?.equipment_name ?? "Equipment"}
                  {asset.serial_number ? ` · ${asset.serial_number}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Priority"
            required
            htmlFor="ticket-priority"
            hint="Critical calls alert the biomedical team immediately. Normal is the default."
          >
            <select
              id="ticket-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as TicketPriority)}
              className={selectClass}
            >
              {PRIORITIES.map((option) => (
                <option key={option} value={option}>
                  {TICKET_PRIORITY_LABELS[option]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Current asset status" htmlFor="ticket-asset-status">
            <input
              id="ticket-asset-status"
              value={
                selectedAsset
                  ? OPERATIONAL_LABELS[selectedAsset.operational_status]
                  : "Select an asset first"
              }
              className={inputClass}
              readOnly
              disabled
            />
          </Field>
        </FormGrid>

        <Field label="Fault description" required htmlFor="ticket-fault">
          <TextField rule="description" multiline
            id="ticket-fault"
            value={faultDescription}
            onValueChange={(draft) => setFaultDescription(draft)}
            className={textareaClass}
            placeholder="Describe the failure, error codes, when it started and patient-safety impact…"
            required
          />
        </Field>

        <div className="flex items-start gap-2 rounded-lg bg-clinical-50 px-3 py-2 text-[11px] leading-relaxed text-clinical-800">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            The call starts as Open and the asset moves to Under Maintenance. Assignment, vendor notes,
            spares and gate passes are handled in the ticket detail.
          </span>
        </div>
      </form>
    </Modal>
  );
}
