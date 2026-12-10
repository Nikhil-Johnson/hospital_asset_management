import { useMemo, useState, type FormEvent } from "react";
import { FilePlus2, Info } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, FormSection, inputClass, selectClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { AMC_LABELS, RISK_LABELS } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { formatCurrency, humanizeEnum, todayIso } from "@/lib/format";
import type {
  IndentOption,
  RegisterAssetInput,
} from "@/hooks/useAssetsData";
import type {
  AmcCmcType,
  BuildingLocationRow,
  CustomFieldDefinitionRow,
  DepartmentRow,
  MasterCatalogRow,
  RiskLevel,
  UserRow,
  VendorRow,
} from "@/types/bmamms";

const RISK_OPTIONS: RiskLevel[] = ["HIGH", "MEDIUM", "LOW"];
const AMC_OPTIONS: AmcCmcType[] = ["NONE", "WARRANTY", "AMC", "CMC"];
const PM_BY_RISK: Record<RiskLevel, number> = { HIGH: 4, MEDIUM: 2, LOW: 1 };

export function RegisterAssetModal({
  appUser,
  catalogs,
  departments,
  locations,
  vendors,
  customFields,
  indentOptions,
  onClose,
  onSubmit,
}: {
  appUser: UserRow;
  catalogs: MasterCatalogRow[];
  departments: DepartmentRow[];
  locations: BuildingLocationRow[];
  vendors: VendorRow[];
  customFields: CustomFieldDefinitionRow[];
  indentOptions: IndentOption[];
  onClose: () => void;
  onSubmit: (input: RegisterAssetInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    indent_id: "",
    catalog_id: "",
    vendor_id: "",
    current_department_id: appUser.department_id ?? "",
    current_location_id: "",
    serial_number: "",
    purchase_cost: "",
    installation_date: todayIso(),
    risk_level: "MEDIUM" as RiskLevel,
    calibration_required: false,
    calibration_cycle_months: "12",
    warranty_start_date: "",
    warranty_end_date: "",
    amc_cmc_type: "NONE" as AmcCmcType,
    amc_cmc_end_date: "",
    insurance_policy_no: "",
    insurance_expiry_date: "",
  });
  const [customValues, setCustomValues] = useState<Record<string, string | boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedIndent = indentOptions.find((row) => row.indent_id === form.indent_id) ?? null;
  const selectedCatalog = catalogs.find((row) => row.catalog_id === form.catalog_id) ?? null;
  const selectedDepartment = departments.find((row) => row.department_id === form.current_department_id) ?? null;

  const customFieldError = useMemo(() => {
    for (const field of customFields) {
      const value = customValues[field.field_key];
      if (field.field_type === "BOOLEAN") {
        if (field.is_required && value !== true) {
          return `${field.field_label} must be confirmed.`;
        }
        continue;
      }
      const textValue = typeof value === "string" ? value.trim() : "";
      if (field.is_required && !textValue) {
        return `${field.field_label} is required.`;
      }
      if (field.field_type === "NUMBER" && textValue && Number.isNaN(Number(textValue))) {
        return `${field.field_label} must be a number.`;
      }
    }
    return null;
  }, [customFields, customValues]);

  function customText(key: string): string {
    const value = customValues[key];
    return typeof value === "string" ? value : "";
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.catalog_id) {
      setError("Select the catalogue item being registered.");
      return;
    }
    if (!form.current_department_id) {
      setError("Select the custodian department.");
      return;
    }
    if (form.calibration_required && !["6", "12"].includes(form.calibration_cycle_months)) {
      setError("Calibration cycle must be 6 or 12 months.");
      return;
    }
    if (form.purchase_cost && Number(form.purchase_cost) < 0) {
      setError("Purchase cost cannot be negative.");
      return;
    }
    if (customFieldError) {
      setError(customFieldError);
      return;
    }

    const attributes: Record<string, string | number | boolean | null> = {};
    for (const field of customFields) {
      const value = customValues[field.field_key];
      if (field.field_type === "BOOLEAN") {
        // Stored as a real JSON boolean, not the string "true".
        attributes[field.field_key] = value === true;
        continue;
      }
      const raw = typeof value === "string" ? value.trim() : "";
      if (!raw) {
        attributes[field.field_key] = null;
      } else if (field.field_type === "NUMBER") {
        attributes[field.field_key] = Number(raw);
      } else {
        attributes[field.field_key] = raw;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        catalog_id: form.catalog_id,
        vendor_id: form.vendor_id || null,
        current_department_id: form.current_department_id,
        current_location_id: form.current_location_id || null,
        serial_number: form.serial_number.trim() || null,
        purchase_cost: form.purchase_cost ? Number(form.purchase_cost) : null,
        installation_date: form.installation_date || null,
        risk_level: form.risk_level,
        calibration_required: form.calibration_required,
        calibration_cycle_months: form.calibration_required ? Number(form.calibration_cycle_months) : null,
        warranty_start_date: form.warranty_start_date || null,
        warranty_end_date: form.warranty_end_date || null,
        amc_cmc_type: form.amc_cmc_type,
        amc_cmc_end_date: form.amc_cmc_type === "NONE" ? null : form.amc_cmc_end_date || null,
        insurance_policy_no: form.insurance_policy_no.trim() || null,
        insurance_expiry_date: form.insurance_expiry_date || null,
        custom_attributes: attributes,
        indent_id: selectedIndent?.indent_id ?? null,
        po_id: selectedIndent?.po?.po_id ?? null,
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
      title="Register new asset"
      description="Creates one assets row with an immutable permanent code and QR payload. PM schedules are generated automatically by the database trigger."
      size="2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="register-asset-form"
            loading={saving}
            icon={<FilePlus2 className="size-4" aria-hidden="true" />}
          >
            Register asset
          </Button>
        </>
      }
    >
      <form id="register-asset-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <FormSection
          title="Procurement link"
          description="Optional: link the asset to a PO_UPLOADED indent. The indent flips to FULFILLED when registered assets reach its quantity."
        >
          <FormGrid>
            <Field label="Fulfil PO_UPLOADED indent" htmlFor="asset-indent" className="sm:col-span-2">
              <select
                id="asset-indent"
                value={form.indent_id}
                onChange={(event) => {
                  const indent = indentOptions.find((row) => row.indent_id === event.target.value);
                  const catalog = indent ? catalogs.find((row) => row.catalog_id === indent.catalog_id) : undefined;
                  setForm((prev) => ({
                    ...prev,
                    indent_id: event.target.value,
                    catalog_id: indent?.catalog_id ?? prev.catalog_id,
                    current_department_id: indent?.department_id ?? prev.current_department_id,
                    vendor_id: indent?.po?.vendor_id ?? prev.vendor_id,
                    risk_level: catalog?.default_risk_level ?? prev.risk_level,
                  }));
                }}
                className={selectClass}
              >
                <option value="">No indent / direct stock-in</option>
                {indentOptions.map((indent) => (
                  <option key={indent.indent_id} value={indent.indent_id}>
                    {indent.indent_no} · {indent.quantity} unit(s)
                    {indent.po ? ` · PO ${indent.po.po_number}` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </FormGrid>
          {selectedIndent ? (
            <div className="grid gap-2 rounded-lg bg-clinical-50 px-3 py-2 text-[11px] text-clinical-800 sm:grid-cols-3">
              <span>PO: {selectedIndent.po?.po_number ?? "—"}</span>
              <span>Indent qty: {selectedIndent.quantity}</span>
              <span>Approved on: {selectedIndent.principal_approved_at ? "recorded" : "—"}</span>
            </div>
          ) : null}
        </FormSection>

        <FormSection title="Equipment & custody">
          <FormGrid>
            <Field
              label="Catalogue item"
              required
              htmlFor="asset-catalog"
              hint={selectedIndent ? "Locked to the catalogue item on the linked indent." : undefined}
            >
              <select
                id="asset-catalog"
                value={form.catalog_id}
                onChange={(event) => {
                  const catalog = catalogs.find((row) => row.catalog_id === event.target.value);
                  setForm((prev) => ({
                    ...prev,
                    catalog_id: event.target.value,
                    risk_level: catalog?.default_risk_level ?? prev.risk_level,
                  }));
                }}
                className={selectClass}
                required
                disabled={Boolean(selectedIndent)}
              >
                <option value="">Select catalogue item…</option>
                {catalogs.map((catalog) => (
                  <option key={catalog.catalog_id} value={catalog.catalog_id}>
                    {catalog.equipment_name}
                    {catalog.model_no ? ` · ${catalog.model_no}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Vendor" htmlFor="asset-vendor">
              <select
                id="asset-vendor"
                value={form.vendor_id}
                onChange={(event) => setForm((prev) => ({ ...prev, vendor_id: event.target.value }))}
                className={selectClass}
              >
                <option value="">Not linked</option>
                {vendors.map((vendor) => (
                  <option key={vendor.vendor_id} value={vendor.vendor_id}>
                    {vendor.vendor_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Custodian department"
              required
              htmlFor="asset-department"
              hint={selectedIndent ? "Locked to the department on the linked indent." : undefined}
            >
              <select
                id="asset-department"
                value={form.current_department_id}
                onChange={(event) => setForm((prev) => ({ ...prev, current_department_id: event.target.value }))}
                className={selectClass}
                required
                disabled={Boolean(selectedIndent)}
              >
                <option value="">Select department…</option>
                {departments.map((department) => (
                  <option key={department.department_id} value={department.department_id}>
                    {department.dept_name} ({department.dept_code})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Location" htmlFor="asset-location">
              <select
                id="asset-location"
                value={form.current_location_id}
                onChange={(event) => setForm((prev) => ({ ...prev, current_location_id: event.target.value }))}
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
          </FormGrid>
          {selectedCatalog ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <Badge tone="neutral">{humanizeEnum(selectedCatalog.asset_category)}</Badge>
              <span>Manufacturer: {selectedCatalog.manufacturer ?? "—"}</span>
              <span>· Default risk: {RISK_LABELS[selectedCatalog.default_risk_level]}</span>
              {selectedDepartment ? <span>· Code prefix: {selectedDepartment.dept_code}</span> : null}
            </div>
          ) : null}
        </FormSection>

        <FormSection
          title="Identity & financials"
          description="The permanent asset code is generated as department code + 7-digit sequence, e.g. CAR0028802."
        >
          <FormGrid>
            <Field label="Serial number" htmlFor="asset-serial">
              <input
                id="asset-serial"
                value={form.serial_number}
                onChange={(event) => setForm((prev) => ({ ...prev, serial_number: event.target.value }))}
                className={inputClass}
                placeholder="Manufacturer serial / service tag"
              />
            </Field>
            <Field label="Purchase cost (₹)" htmlFor="asset-cost">
              <input
                id="asset-cost"
                type="number"
                min={0}
                step="0.01"
                value={form.purchase_cost}
                onChange={(event) => setForm((prev) => ({ ...prev, purchase_cost: event.target.value }))}
                className={inputClass}
                placeholder="e.g. 850000"
              />
            </Field>
            <Field label="Installation date" htmlFor="asset-install">
              <input
                id="asset-install"
                type="date"
                value={form.installation_date}
                onChange={(event) => setForm((prev) => ({ ...prev, installation_date: event.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field
              label="Risk level"
              required
              htmlFor="asset-risk"
              hint={`PM rate: ${PM_BY_RISK[form.risk_level]} visits/month at ${RISK_LABELS[form.risk_level]} risk.`}
            >
              <select
                id="asset-risk"
                value={form.risk_level}
                onChange={(event) => setForm((prev) => ({ ...prev, risk_level: event.target.value as RiskLevel }))}
                className={selectClass}
              >
                {RISK_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {RISK_LABELS[option]} · {PM_BY_RISK[option]}/mo
                  </option>
                ))}
              </select>
            </Field>
          </FormGrid>
        </FormSection>

        <FormSection title="Maintenance, warranty & coverage">
          <FormGrid>
            <Field label="Calibration required" htmlFor="asset-cal-required">
              <label className="flex h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700">
                <input
                  id="asset-cal-required"
                  type="checkbox"
                  checked={form.calibration_required}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, calibration_required: event.target.checked }))
                  }
                  className="size-4 rounded border-slate-300 text-clinical-600"
                />
                Track calibration cycle
              </label>
            </Field>
            <Field label="Calibration cycle" htmlFor="asset-cal-cycle">
              <select
                id="asset-cal-cycle"
                value={form.calibration_cycle_months}
                onChange={(event) => setForm((prev) => ({ ...prev, calibration_cycle_months: event.target.value }))}
                className={selectClass}
                disabled={!form.calibration_required}
              >
                <option value="6">6 months</option>
                <option value="12">12 months</option>
              </select>
            </Field>
            <Field label="Warranty start" htmlFor="asset-warranty-start">
              <input
                id="asset-warranty-start"
                type="date"
                value={form.warranty_start_date}
                onChange={(event) => setForm((prev) => ({ ...prev, warranty_start_date: event.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Warranty end" htmlFor="asset-warranty-end">
              <input
                id="asset-warranty-end"
                type="date"
                value={form.warranty_end_date}
                onChange={(event) => setForm((prev) => ({ ...prev, warranty_end_date: event.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="AMC / CMC type" htmlFor="asset-amc-type">
              <select
                id="asset-amc-type"
                value={form.amc_cmc_type}
                onChange={(event) => setForm((prev) => ({ ...prev, amc_cmc_type: event.target.value as AmcCmcType }))}
                className={selectClass}
              >
                {AMC_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {AMC_LABELS[option]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="AMC / CMC end" htmlFor="asset-amc-end">
              <input
                id="asset-amc-end"
                type="date"
                value={form.amc_cmc_end_date}
                onChange={(event) => setForm((prev) => ({ ...prev, amc_cmc_end_date: event.target.value }))}
                className={inputClass}
                disabled={form.amc_cmc_type === "NONE"}
              />
            </Field>
            <Field label="Insurance policy no." htmlFor="asset-insurance-no">
              <input
                id="asset-insurance-no"
                value={form.insurance_policy_no}
                onChange={(event) => setForm((prev) => ({ ...prev, insurance_policy_no: event.target.value }))}
                className={inputClass}
                placeholder="Policy number"
              />
            </Field>
            <Field label="Insurance expiry" htmlFor="asset-insurance-expiry">
              <input
                id="asset-insurance-expiry"
                type="date"
                value={form.insurance_expiry_date}
                onChange={(event) => setForm((prev) => ({ ...prev, insurance_expiry_date: event.target.value }))}
                className={inputClass}
              />
            </Field>
          </FormGrid>
        </FormSection>

        {customFields.length > 0 ? (
          <FormSection
            title="Custom attributes"
            description="Definitions come from custom_field_definitions; values are stored in assets.custom_attributes JSONB."
          >
            <FormGrid>
              {customFields.map((field) => (
                <Field
                  key={field.field_id}
                  label={field.field_label}
                  required={field.is_required}
                  htmlFor={`custom-${field.field_key}`}
                >
                  {field.field_type === "BOOLEAN" ? (
                    <label
                      htmlFor={`custom-${field.field_key}`}
                      className="flex h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm"
                    >
                      <input
                        id={`custom-${field.field_key}`}
                        type="checkbox"
                        checked={customValues[field.field_key] === true}
                        onChange={(event) =>
                          setCustomValues((prev) => ({ ...prev, [field.field_key]: event.target.checked }))
                        }
                        className="size-4 rounded border-slate-300 text-clinical-600 focus:ring-clinical-200"
                      />
                      Yes
                    </label>
                  ) : field.field_type === "DROPDOWN" ? (
                    <select
                      id={`custom-${field.field_key}`}
                      value={customText(field.field_key)}
                      onChange={(event) =>
                        setCustomValues((prev) => ({ ...prev, [field.field_key]: event.target.value }))
                      }
                      className={selectClass}
                    >
                      <option value="">Select…</option>
                      {(field.options_json as string[] | null)?.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : field.field_type === "DATE" ? (
                    <input
                      id={`custom-${field.field_key}`}
                      type="date"
                      value={customText(field.field_key)}
                      onChange={(event) =>
                        setCustomValues((prev) => ({ ...prev, [field.field_key]: event.target.value }))
                      }
                      className={inputClass}
                    />
                  ) : field.field_type === "NUMBER" ? (
                    <input
                      id={`custom-${field.field_key}`}
                      type="number"
                      value={customText(field.field_key)}
                      onChange={(event) =>
                        setCustomValues((prev) => ({ ...prev, [field.field_key]: event.target.value }))
                      }
                      className={inputClass}
                    />
                  ) : (
                    <input
                      id={`custom-${field.field_key}`}
                      value={customText(field.field_key)}
                      onChange={(event) =>
                        setCustomValues((prev) => ({ ...prev, [field.field_key]: event.target.value }))
                      }
                      className={inputClass}
                    />
                  )}
                </Field>
              ))}
            </FormGrid>
          </FormSection>
        ) : null}

        <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Registering this asset inserts into <code className="rounded bg-white/70 px-1">assets</code>; the Stage-1
            trigger then generates up to three months of PM schedules. The code and QR payload are written once and never
            change.
          </span>
        </div>

        {form.purchase_cost ? (
          <p className="text-[11px] text-slate-500">
            Purchase cost will be stored as {formatCurrency(Number(form.purchase_cost))}.
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
