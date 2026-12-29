import { formatCount } from "@/lib/display";
import { useAuth } from "@/context/AuthContext";
import { stickerPdf } from "@/lib/exports";
import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Printer, ShieldCheck, Trash2 } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Form";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { RISK_TONES, STATUS_TONES, AMC_LABELS, OPERATIONAL_LABELS, RISK_LABELS } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { expiryState, formatCurrency, formatDate, formatDateTime, humanizeEnum } from "@/lib/format";
import { buildQrPayload } from "@/lib/assetCodes";
import type { AssetWithRefs } from "@/hooks/useAssetsData";
import type { CustomFieldDefinitionRow, Json } from "@/types/bmamms";

export function AssetDetailModal({
  asset,
  customFields,
  canVerify,
  canDelete,
  onVerify,
  onDelete,
  onClose,
}: {
  asset: AssetWithRefs;
  customFields: CustomFieldDefinitionRow[];
  canVerify: boolean;
  canDelete: boolean;
  onVerify: (assetId: string) => Promise<void>;
  onDelete: (assetId: string) => Promise<void>;
  onClose: () => void;
}) {
  const stickerRef = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { hospitalName, hospitalCode } = useAuth();
  const qrValue = buildQrPayload(hospitalCode, asset.permanent_asset_code);

  const customAttributes = normalizeAttributes(asset.custom_attributes);
  const customKeys = Array.from(
    new Set([...customFields.map((field) => field.field_key), ...Object.keys(customAttributes)]),
  );

  const [download, setDownload] = useState("");
  function printSticker() {
    if (!stickerRef.current) return;
    try {
      const blob = stickerPdf(stickerRef.current.toDataURL("image/png"), hospitalName,
        asset.permanent_asset_code, asset.catalog?.equipment_name ?? "Biomedical asset",
        asset.department?.dept_name ?? "Department not set", asset.serial_number);
      const url = URL.createObjectURL(blob);
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
        setDownload(current => current === url ? "" : current);
      }, 60_000);
      if (!window.open(url, "_blank", "noopener,noreferrer")) setDownload(url);
    } catch (cause) {
      setError(friendlyError(cause));
    }
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={asset.permanent_asset_code}
        description={asset.catalog?.equipment_name ?? "Biomedical asset"}
        size="2xl"
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Close
            </Button>
            {canVerify ? (
              <Button
                variant="success"
                loading={busy}
                icon={<ShieldCheck className="size-4" aria-hidden="true" />}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await onVerify(asset.asset_id);
                    onClose();
                  } catch (cause) {
                    setError(friendlyError(cause));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Verify asset
              </Button>
            ) : null}
            {canDelete ? (
              <Button
                variant="danger"
                icon={<Trash2 className="size-4" aria-hidden="true" />}
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                Soft-delete
              </Button>
            ) : null}
          </>
        }
      >
        <div className="space-y-4">
          {error ? <Banner tone="danger">{error}</Banner> : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-stone-200 pb-3 text-[12.5px] font-medium leading-none text-stone-600">
            <Badge status tone={STATUS_TONES[asset.operational_status]}>{OPERATIONAL_LABELS[asset.operational_status]}</Badge>
            <span className="text-[12.5px] font-medium leading-none text-stone-600">{humanizeEnum(asset.asset_category)}</span>
            <Badge status tone={RISK_TONES[asset.risk_level]}>{RISK_LABELS[asset.risk_level]} risk</Badge>
            <Badge status tone={asset.is_verified ? "success" : "warning"}>
              {asset.is_verified ? asset.verifier ? "Verified by " + asset.verifier.full_name : "Verified" : "Unverified"}
            </Badge>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
            <div className="space-y-4">
              <section>
                <h3 className="mb-2 font-serif text-base font-semibold text-stone-900">Specifications</h3>
                <dl className="grid gap-x-4 gap-y-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs sm:grid-cols-2">
                  <Spec label="Serial number" value={asset.serial_number ?? "Not set"} mono />
                  <Spec label="Manufacturer" value={asset.catalog?.manufacturer ?? "Not set"} />
                  <Spec label="Model" value={asset.catalog?.model_no ?? "Not set"} />
                  <Spec label="Vendor" value={asset.vendor?.vendor_name ?? "Not set"} />
                  <Spec label="Department" value={asset.department ? `${asset.department.dept_name} (${asset.department.dept_code})` : "Not set"} />
                  <Spec
                    label="Location"
                    value={
                      asset.location
                        ? [asset.location.building_name, asset.location.floor, asset.location.room_ward_name]
                            .filter(Boolean)
                            .join(" · ")
                        : "Not set"
                    }
                  />
                  <Spec label="Purchase cost" value={formatCurrency(asset.purchase_cost)} />
                  <Spec label="Installed" value={formatDate(asset.installation_date)} />
                  <Spec label="PM frequency" value={`${asset.pm_frequency_per_month ?? derivedPm(asset.risk_level)}/month`} />
                  <Spec label="Calibration" value={!asset.calibration_required ? "Not required" :
                    asset.calibration_cycle_months ? "Every " + formatCount(asset.calibration_cycle_months, "month") : "Required"} />
                  <Spec label="PO" value={asset.po_id ? "Linked" : "Not set"} />
                  <Spec label="Created" value={formatDateTime(asset.created_at)} />
                </dl>
              </section>

              <section>
                <h3 className="mb-2 font-serif text-base font-semibold text-stone-900">Coverage & expiry</h3>
                <dl className="grid gap-3 text-xs tabular-nums sm:grid-cols-3">
                  <Expiry label="Warranty" date={asset.warranty_end_date ?? (asset.amc_cmc_type === "WARRANTY" ? asset.amc_cmc_end_date : null)} />
                  {asset.amc_cmc_type === "AMC" || asset.amc_cmc_type === "CMC" ? (
                    <Expiry label={AMC_LABELS[asset.amc_cmc_type]} date={asset.amc_cmc_end_date} />
                  ) : null}
                  <Expiry label="Insurance" date={asset.insurance_expiry_date} />
                </dl>
                {asset.insurance_policy_no ? (
                  <p className="mt-2 text-[11px] text-slate-500">Policy no: {asset.insurance_policy_no}</p>
                ) : null}
              </section>

              {customKeys.length > 0 && (
                <section>
                  <h3 className="mb-2 font-serif text-base font-semibold text-stone-900">Custom attributes</h3>
                  <dl className="grid gap-x-4 gap-y-2 rounded-xl border border-slate-100 p-3 text-xs sm:grid-cols-2">
                    {customKeys.map((key) => {
                      const definition = customFields.find((field) => field.field_key === key);
                      const raw = customAttributes[key];
                      return (
                        <Spec
                          key={key}
                          label={definition?.field_label ?? humanizeEnum(key)}
                          value={formatAttribute(raw, definition)}
                        />
                      );
                    })}
                  </dl>
                </section>
              )}
            </div>

            <aside className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="rounded-lg bg-white p-2">
                <QRCodeCanvas ref={stickerRef} value={qrValue} size={820} style={{ width: 164, height: 164 }}
                  level="M" marginSize={4} minVersion={4} boostLevel={false} />
              </div>
              <Button size="sm" variant="secondary" icon={<Printer className="size-3.5" aria-hidden="true" />} onClick={printSticker}>
                Open QR sticker
              </Button>
              {download && <a href={download} download={asset.permanent_asset_code + ".pdf"} className="text-xs underline">Download sticker PDF</a>}
            </aside>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Soft-delete this asset?"
        message={
          <div className="space-y-2">
            <p>
              <strong>{asset.permanent_asset_code}</strong> will disappear from the registry and dashboards. PM schedule
              rows remain in the database and no hard delete occurs.
            </p>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              The permanent asset code is immutable and cannot be reused by a new asset.
            </p>
          </div>
        }
        confirmLabel="Soft-delete asset"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setBusy(true);
          setError(null);
          try {
            await onDelete(asset.asset_id);
            setConfirmDelete(false);
            onClose();
          } catch (cause) {
            setError(friendlyError(cause));
            setConfirmDelete(false);
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}

function Spec({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-0.5 text-slate-700 ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function Expiry({ label, date }: { label: string; date: string | null }) {
  const state = expiryState(date);
  const suffix = state === "expired" ? " (expired)" : state === "soon" ? " (due soon)" : "";
  return <Spec label={label} value={formatDate(date) + suffix} />;
}

function derivedPm(risk: AssetWithRefs["risk_level"]): number {
  return risk === "HIGH" ? 4 : risk === "MEDIUM" ? 2 : 1;
}

function normalizeAttributes(value: Json): Record<string, Json | undefined> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, Json | undefined>;
}

/** Booleans render as Yes/No; legacy string booleans are tolerated. */
function formatAttribute(
  raw: Json | undefined,
  definition: CustomFieldDefinitionRow | undefined,
): string {
  if (raw === undefined || raw === null || raw === "") return "Not set";
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  if (definition?.field_type === "BOOLEAN" && (raw === "true" || raw === "false")) {
    return raw === "true" ? "Yes" : "No";
  }
  if (typeof raw === "object") {
    try {
      return JSON.stringify(raw);
    } catch {
      return "Not set";
    }
  }
  return String(raw);
}
