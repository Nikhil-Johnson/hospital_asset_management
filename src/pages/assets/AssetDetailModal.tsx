import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { BadgeCheck, Printer, ShieldCheck, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Form";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { AMC_LABELS, OPERATIONAL_LABELS, RISK_LABELS, RISK_TONES, STATUS_TONES } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { expiryState, formatCurrency, formatDate, formatDateTime, humanizeEnum } from "@/lib/format";
import { qrValueForAsset } from "@/lib/assetCodes";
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
  const stickerRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const qrValue = qrValueForAsset(asset.permanent_asset_code, asset.qr_code_payload);

  const customAttributes = normalizeAttributes(asset.custom_attributes);
  const customKeys = Array.from(
    new Set([...customFields.map((field) => field.field_key), ...Object.keys(customAttributes)]),
  );

  function printSticker() {
    const svg = stickerRef.current?.querySelector("svg");
    if (!svg) {
      setError("The QR code is still rendering. Try again in a moment.");
      return;
    }

    const win = window.open("", "_blank", "width=440,height=640");
    if (!win) {
      setError("Your browser blocked the print window. Allow pop-ups for this site and retry.");
      return;
    }

    const html = `<!doctype html>
<html><head><meta charset="utf-8" /><title>${escapeHtml(asset.permanent_asset_code)} · QR sticker</title>
<style>
  @page { margin: 10mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; margin: 0; color: #0f172a; }
  .sticker { width: 70mm; border: 1px solid #cbd5e1; border-radius: 6px; padding: 5mm; text-align: center; }
  .hospital { font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #0f766e; font-weight: 700; }
  .name { font-size: 12px; font-weight: 700; margin: 2mm 0 1mm; }
  .dept { font-size: 9px; color: #475569; }
  .qr { margin: 3mm auto; }
  .code { font-family: Consolas, monospace; font-size: 14px; font-weight: 700; letter-spacing: .06em; }
  .meta { font-size: 8px; color: #64748b; margin-top: 1.5mm; }
</style></head>
<body><div class="sticker">
  <div class="hospital">Govt. Medical College Hospital · BMAMMS</div>
  <div class="name">${escapeHtml(asset.catalog?.equipment_name ?? "Biomedical asset")}</div>
  <div class="dept">${escapeHtml(asset.department?.dept_name ?? "Department")} · ${escapeHtml(asset.department?.dept_code ?? "")}</div>
  <div class="qr">${svg.outerHTML}</div>
  <div class="code">${escapeHtml(asset.permanent_asset_code)}</div>
  <div class="meta">S/N ${escapeHtml(asset.serial_number ?? "Not set")} · Risk ${escapeHtml(RISK_LABELS[asset.risk_level])}</div>
</div>
<script>window.onload = function () { window.focus(); window.print(); };</script>
</body></html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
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

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={RISK_TONES[asset.risk_level]}>{RISK_LABELS[asset.risk_level]} risk</Badge>
            <Badge tone={STATUS_TONES[asset.operational_status]}>{OPERATIONAL_LABELS[asset.operational_status]}</Badge>
            <Badge tone={asset.is_verified ? "success" : "warning"}>
              {asset.is_verified ? `Verified${asset.verifier ? ` · ${asset.verifier.full_name}` : ""}` : "Unverified"}
            </Badge>
            <Badge tone={asset.calibration_required ? "info" : "neutral"}>
              {asset.calibration_required ? `Calibration every ${asset.calibration_cycle_months ?? "Not set"} mo` : "No calibration"}
            </Badge>
            <Badge tone="neutral">{humanizeEnum(asset.asset_category)}</Badge>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
            <div className="space-y-4">
              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Specifications</h3>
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
                  <Spec label="AMC / CMC" value={AMC_LABELS[asset.amc_cmc_type]} />
                  <Spec label="PO" value={asset.po_id ? "Linked" : "Not set"} />
                  <Spec label="Created" value={formatDateTime(asset.created_at)} />
                </dl>
              </section>

              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Coverage & expiry</h3>
                <div className="flex flex-wrap gap-2">
                  <ExpiryBadge label="Warranty" date={asset.warranty_end_date} />
                  <ExpiryBadge label={asset.amc_cmc_type === "NONE" ? "AMC / CMC" : AMC_LABELS[asset.amc_cmc_type]} date={asset.amc_cmc_end_date} />
                  <ExpiryBadge label="Insurance" date={asset.insurance_expiry_date} />
                </div>
                {asset.insurance_policy_no ? (
                  <p className="mt-2 text-[11px] text-slate-500">Policy no: {asset.insurance_policy_no}</p>
                ) : null}
              </section>

              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Custom attributes</h3>
                {customKeys.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-500">
                    No custom field definitions exist yet. Add them under System Settings → Custom fields.
                  </p>
                ) : (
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
                )}
              </section>
            </div>

            <aside className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div ref={stickerRef} className="rounded-lg bg-white p-2">
                <QRCodeSVG value={qrValue} size={148} level="M" marginSize={2} />
              </div>
              <p className="font-mono text-sm font-bold tracking-wide text-slate-900">{asset.permanent_asset_code}</p>
              <p className="text-center text-[10px] leading-snug text-slate-500">
                QR encodes the asset code, hospital, equipment, department and serial number.
              </p>
              <Button size="sm" variant="secondary" icon={<Printer className="size-3.5" aria-hidden="true" />} onClick={printSticker}>
                Print QR sticker
              </Button>
              {asset.is_verified ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                  <BadgeCheck className="size-3" aria-hidden="true" />
                  Verification recorded
                </span>
              ) : null}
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

function ExpiryBadge({ label, date }: { label: string; date: string | null }) {
  const state = expiryState(date);
  const tone = state === "expired" ? "danger" : state === "soon" ? "warning" : state === "valid" ? "success" : "neutral";
  return (
    <Badge tone={tone}>
      {label}: {date ? `${formatDate(date)}${state === "expired" ? " (expired)" : state === "soon" ? " (due soon)" : ""}` : "not set"}
    </Badge>
  );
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
