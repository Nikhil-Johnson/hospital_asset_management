import { useMemo, useState, type FormEvent } from "react";
import { Mail, Pencil, Phone, Search, Trash2, Truck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass, textareaClass } from "@/components/ui/Form";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { VENDOR_TYPE_LABELS } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import type { VendorInput } from "@/hooks/useMastersData";
import type { VendorRow, VendorType } from "@/types/bmamms";

const VENDOR_TYPES: VendorType[] = ["MANUFACTURER", "SUPPLIER", "AMC_SERVICE_AGENCY", "CALIBRATION_LAB"];

const TYPE_TONES: Record<VendorType, "clinical" | "neutral" | "info" | "success"> = {
  MANUFACTURER: "clinical",
  SUPPLIER: "neutral",
  AMC_SERVICE_AGENCY: "info",
  CALIBRATION_LAB: "success",
};

export function VendorsTab({
  vendors,
  loading,
  canEdit,
  onCreate,
  onUpdate,
  onDelete,
}: {
  vendors: VendorRow[];
  loading: boolean;
  canEdit: boolean;
  onCreate: (input: VendorInput) => Promise<void>;
  onUpdate: (vendorId: string, input: VendorInput) => Promise<void>;
  onDelete: (vendorId: string) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState<VendorType | "ALL">("ALL");
  const [formTarget, setFormTarget] = useState<VendorRow | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VendorRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return vendors.filter((row) => {
      if (type !== "ALL" && row.vendor_type !== type) return false;
      if (!term) return true;
      return [row.vendor_name, row.contact_person, row.email, row.phone, row.address]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [search, type, vendors]);

  const counts = VENDOR_TYPES.map((vendorType) => ({
    type: vendorType,
    count: vendors.filter((row) => row.vendor_type === vendorType).length,
  }));

  return (
    <>
      <Card>
        <CardHeader
          title="Vendors & service agencies"
          description="Manufacturers, suppliers, AMC service agencies and calibration labs used by procurement and maintenance."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {counts.map((entry) => (
                <Badge key={entry.type} tone={TYPE_TONES[entry.type]}>
                  {VENDOR_TYPE_LABELS[entry.type]}: {entry.count}
                </Badge>
              ))}
              {canEdit ? (
                <Button size="sm" onClick={() => setFormTarget("new")}>
                  + Add vendor
                </Button>
              ) : null}
            </div>
          }
        />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search vendor, contact, email or phone…"
                className={`${inputClass} pl-9`}
                aria-label="Search vendors"
              />
            </div>
            <select
              value={type}
              onChange={(event) => setType(event.target.value as VendorType | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by vendor type"
            >
              <option value="ALL">All vendor types</option>
              {VENDOR_TYPES.map((option) => (
                <option key={option} value={option}>
                  {VENDOR_TYPE_LABELS[option]}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Truck}
              title={loading ? "Loading vendors…" : "No vendors match"}
              description={
                loading
                  ? "Reading vendors_agencies from your hospital."
                  : "Adjust the filters, or add a manufacturer / supplier / agency."
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((vendor) => (
                <div
                  key={vendor.vendor_id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{vendor.vendor_name}</p>
                        <Badge tone={TYPE_TONES[vendor.vendor_type]} className="mt-1">
                          {VENDOR_TYPE_LABELS[vendor.vendor_type]}
                        </Badge>
                      </div>
                      {canEdit ? (
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => setFormTarget(vendor)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-clinical-50 hover:text-clinical-700"
                            aria-label={`Edit ${vendor.vendor_name}`}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(vendor);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Soft-delete ${vendor.vendor_name}`}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <dl className="mt-2 space-y-1 text-xs text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <Truck className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>{vendor.contact_person ?? "No contact person"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Mail className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="truncate">{vendor.email ?? "No email"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>{vendor.phone ?? "No phone"}</span>
                      </div>
                    </dl>
                    {vendor.address ? (
                      <p className="mt-2 line-clamp-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                        {vendor.address}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {formTarget ? (
        <VendorFormModal
          vendor={formTarget === "new" ? null : formTarget}
          onClose={() => setFormTarget(null)}
          onSubmit={async (input) => {
            if (formTarget === "new") {
              await onCreate(input);
            } else {
              await onUpdate(formTarget.vendor_id, input);
            }
            setFormTarget(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Soft-delete vendor?"
        message={
          <div className="space-y-2">
            <p>
              <strong>{deleteTarget?.vendor_name}</strong> will be hidden from new indent, PO and calibration pickers.
              Existing records keep their vendor reference.
            </p>
            {deleteError ? <p className="text-xs font-semibold text-rose-600">{deleteError}</p> : null}
          </div>
        }
        confirmLabel="Soft-delete"
        busy={deleteBusy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleteBusy(true);
          setDeleteError(null);
          try {
            await onDelete(deleteTarget.vendor_id);
            setDeleteTarget(null);
          } catch (cause) {
            setDeleteError(friendlyError(cause));
          } finally {
            setDeleteBusy(false);
          }
        }}
      />
    </>
  );
}

function VendorFormModal({
  vendor,
  onClose,
  onSubmit,
}: {
  vendor: VendorRow | null;
  onClose: () => void;
  onSubmit: (input: VendorInput) => Promise<void>;
}) {
  const [form, setForm] = useState<VendorInput>({
    vendor_name: vendor?.vendor_name ?? "",
    vendor_type: vendor?.vendor_type ?? "SUPPLIER",
    contact_person: vendor?.contact_person ?? null,
    email: vendor?.email ?? null,
    phone: vendor?.phone ?? null,
    address: vendor?.address ?? null,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.vendor_name.trim()) {
      setError("Vendor name is required.");
      return;
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Enter a valid email address, or leave it blank.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        ...form,
        vendor_name: form.vendor_name.trim(),
        contact_person: form.contact_person?.trim() || null,
        email: form.email?.trim().toLowerCase() || null,
        phone: form.phone?.trim() || null,
        address: form.address?.trim() || null,
      });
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
      title={vendor ? "Edit vendor" : "Add vendor"}
      description="Keep contact details current — procurement and calibration workflows link to this record."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="vendor-form" loading={saving}>
            {vendor ? "Save changes" : "Add vendor"}
          </Button>
        </>
      }
    >
      <form id="vendor-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <FormGrid>
          <Field label="Vendor / agency name" required htmlFor="vendor-name">
            <input
              id="vendor-name"
              value={form.vendor_name}
              onChange={(event) => setForm((prev) => ({ ...prev, vendor_name: event.target.value }))}
              className={inputClass}
              placeholder="e.g. GE HealthCare"
              required
            />
          </Field>
          <Field label="Vendor type" required htmlFor="vendor-type">
            <select
              id="vendor-type"
              value={form.vendor_type}
              onChange={(event) => setForm((prev) => ({ ...prev, vendor_type: event.target.value as VendorType }))}
              className={selectClass}
            >
              {VENDOR_TYPES.map((option) => (
                <option key={option} value={option}>
                  {VENDOR_TYPE_LABELS[option]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Contact person" htmlFor="vendor-contact">
            <input
              id="vendor-contact"
              value={form.contact_person ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, contact_person: event.target.value || null }))}
              className={inputClass}
              placeholder="Full name"
            />
          </Field>
          <Field label="Phone" htmlFor="vendor-phone">
            <input
              id="vendor-phone"
              value={form.phone ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value || null }))}
              className={inputClass}
              placeholder="+91 …"
            />
          </Field>
          <Field label="Email" htmlFor="vendor-email" className="sm:col-span-2">
            <input
              id="vendor-email"
              type="email"
              value={form.email ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value || null }))}
              className={inputClass}
              placeholder="service@vendor.example"
            />
          </Field>
        </FormGrid>
        <Field label="Address" htmlFor="vendor-address">
          <textarea
            id="vendor-address"
            value={form.address ?? ""}
            onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value || null }))}
            className={textareaClass}
            placeholder="Street, city, state, PIN"
          />
        </Field>
      </form>
    </Modal>
  );
}
