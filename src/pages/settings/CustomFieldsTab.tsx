import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/context/AuthContext";
import { useMemo, useState, type FormEvent } from "react";
import { ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import type { CustomFieldInput, useSettingsData } from "@/hooks/useSettingsData";
import { friendlyError } from "@/lib/errors";
import { CUSTOM_FIELD_TYPE_LABELS, CUSTOM_FIELD_TYPE_TONES } from "@/lib/display";
import { formatDateTime } from "@/lib/format";
import type { CustomFieldDefinitionRow, CustomFieldType } from "@/types/bmamms";

type SettingsData = ReturnType<typeof useSettingsData>;
type Feedback = { tone: "success" | "danger"; message: string } | null;

const FIELD_TYPES: CustomFieldType[] = ["TEXT", "NUMBER", "DATE", "DROPDOWN", "BOOLEAN"];

function fieldOptions(field: CustomFieldDefinitionRow): string[] {
  if (!Array.isArray(field.options_json)) return [];
  return field.options_json.filter((option): option is string => typeof option === "string");
}

function FieldModal({
  field,
  onClose,
  onSubmit,
}: {
  field: CustomFieldDefinitionRow | null;
  onClose: () => void;
  onSubmit: (input: CustomFieldInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    field_key: field?.field_key ?? "",
    field_label: field?.field_label ?? "",
    field_type: (field?.field_type ?? "TEXT") as CustomFieldType,
    is_required: field?.is_required ?? false,
    options: field ? fieldOptions(field).join(", ") : "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const options =
        form.field_type === "DROPDOWN"
          ? form.options
              .split(",")
              .map((option) => option.trim())
              .filter(Boolean)
          : null;
      await onSubmit({
        field_key: form.field_key,
        field_label: form.field_label,
        field_type: form.field_type,
        is_required: form.is_required,
        options,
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
      title={field ? `Edit ${field.field_label}` : "Add custom field"}
      description="Definitions become inputs on the asset registration form and keys inside the asset’s custom attributes."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="custom-field-form" loading={saving}>
            {field ? "Save field" : "Create field"}
          </Button>
        </>
      }
    >
      <form id="custom-field-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <FormGrid>
          <Field
            label="Field key"
            required
            htmlFor="field-key"
            hint="Lowercase letters and underscores"
          >
            <TextField rule="key"
              id="field-key"
              value={form.field_key}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, field_key: draft }))}
              className={inputClass}
              disabled={Boolean(field)}
              required
            />
          </Field>
          <Field label="Display label" required htmlFor="field-label">
            <TextField rule="person"
              id="field-label"
              value={form.field_label}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, field_label: draft }))}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Field type" required htmlFor="field-type">
            <select
              id="field-type"
              value={form.field_type}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, field_type: event.target.value as CustomFieldType }))
              }
              className={selectClass}
            >
              {FIELD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {CUSTOM_FIELD_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Validation" htmlFor="field-required">
            <label
              htmlFor="field-required"
              className="flex h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm"
            >
              <input
                id="field-required"
                type="checkbox"
                checked={form.is_required}
                onChange={(event) => setForm((prev) => ({ ...prev, is_required: event.target.checked }))}
                className="size-4 rounded border-slate-300 text-clinical-600 focus:ring-clinical-200"
              />
              Required on asset registration
            </label>
          </Field>
          {form.field_type === "DROPDOWN" ? (
            <Field
              label="Dropdown options"
              required
              htmlFor="field-options"
              hint="Comma separated, e.g. Adult, Paediatric, Neonatal"
              className="sm:col-span-2"
            >
              <TextField rule="text"
                id="field-options"
                value={form.options}
                onValueChange={(draft) => setForm((prev) => ({ ...prev, options: draft }))}
                className={inputClass}
                required
              />
            </Field>
          ) : null}
        </FormGrid>
        {form.field_type === "BOOLEAN" ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
            Boolean fields render as a Yes / No checkbox and store a real JSON boolean
            (<code className="font-mono">true</code> / <code className="font-mono">false</code>) inside{" "}
            the asset’s custom attributes.
          </p>
        ) : null}
        {field ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            The field key is immutable. Existing assets store values under{" "}
            <code className="font-mono">{field.field_key}</code>. Changing the type only affects new entries.
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

export function CustomFieldsTab({ data }: { data: SettingsData }) {
  const { role } = useAuth();
  if (role !== "SUPER_ADMIN" && role !== "HOSPITAL_ADMIN") return null;
  return <CustomFieldsContent data={data} canEdit={role === "SUPER_ADMIN"} />;
}

function CustomFieldsContent({ data, canEdit }: { data: SettingsData; canEdit: boolean }) {
  const [modal, setModal] = useState<{ field: CustomFieldDefinitionRow | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomFieldDefinitionRow | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState(false);

  const usage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const asset of data.assets) {
      const attributes = asset.custom_attributes;
      if (!attributes || typeof attributes !== "object" || Array.isArray(attributes)) continue;
      for (const [key, value] of Object.entries(attributes)) {
        if (value === null || value === undefined || value === "") continue;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [data.assets]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      await data.softDeleteCustomField(deleteTarget.field_id);
      setFeedback({
        tone: "success",
        message: `${deleteTarget.field_label} soft-deleted. Existing asset attribute values are retained.`,
      });
      setDeleteTarget(null);
    } catch (cause) {
      setFeedback({ tone: "danger", message: friendlyError(cause) });
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <Card>
        <CardHeader
          title="Dynamic asset fields"
          description="Hospital-specific attributes rendered on the asset form. Supported types: text, number, date, dropdown and boolean."
          action={
            <div className="flex items-center gap-2">
              {canEdit && (
                <Button
                  size="sm"
                  icon={<Plus className="size-3.5" aria-hidden="true" />}
                  onClick={() => setModal({ field: null })}
                >
                  Add field
                </Button>
              )}
            </div>
          }
        />
        <CardBody>
          {data.customFields.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No custom fields defined"
              description="Add fields such as sterilisation cycle, implant type or a boolean 'MRI safe' flag."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Label</th>
                    <th className="px-3 py-2.5">Key</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Required</th>
                    <th className="px-3 py-2.5">Options</th>
                    <th className="px-3 py-2.5 text-right">Assets with value</th>
                    <th className="px-3 py-2.5">Updated</th>
                    {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.customFields.map((field) => {
                    const options = fieldOptions(field);
                    return (
                      <tr key={field.field_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-semibold text-slate-800">{field.field_label}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">{field.field_key}</td>
                        <td className="px-3 py-2.5">
                          <Badge tone={CUSTOM_FIELD_TYPE_TONES[field.field_type]}>
                            {CUSTOM_FIELD_TYPE_LABELS[field.field_type]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {field.is_required ? "Required" : "Optional"}
                        </td>
                        <td className="max-w-[220px] px-3 py-2.5 text-xs text-slate-600">
                          {options.length > 0 ? options.join(", ") : "Not set"}
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-slate-700">
                          {usage.get(field.field_key) ?? 0}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-500">
                          {formatDateTime(field.updated_at)}
                        </td>
                        {canEdit && (
                          <td className="px-3 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<Pencil className="size-3" aria-hidden="true" />}
                                onClick={() => setModal({ field })}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Trash2 className="size-3 text-rose-600" aria-hidden="true" />}
                                onClick={() => setDeleteTarget(field)}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {canEdit && modal ? (
        <FieldModal
          field={modal.field}
          onClose={() => setModal(null)}
          onSubmit={async (input) => {
            if (modal.field) {
              await data.updateCustomField(modal.field.field_id, {
                field_label: input.field_label,
                field_type: input.field_type,
                is_required: input.is_required,
                options: input.options,
              });
            } else {
              await data.createCustomField(input);
            }
            setModal(null);
            setFeedback({ tone: "success", message: `Custom field ${input.field_label} saved.` });
          }}
        />
      ) : null}

      <ConfirmDialog
        open={canEdit && deleteTarget !== null}
        title="Soft-delete this custom field?"
        message={
          <div className="space-y-2">
            <p>
              <strong>{deleteTarget?.field_label}</strong> will no longer appear on new asset registrations.
            </p>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Values already stored in the asset’s custom attributes are kept. BMAMMS never hard-deletes definitions.
            </p>
          </div>
        }
        confirmLabel="Soft-delete"
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
