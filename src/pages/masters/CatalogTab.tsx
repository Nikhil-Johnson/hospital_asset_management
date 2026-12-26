import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Search, Stethoscope, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { RISK_LABELS, RISK_TONES } from "@/lib/display";
import { friendlyError } from "@/lib/errors";
import { humanizeEnum } from "@/lib/format";
import type { CatalogInput, CatalogWithStats } from "@/hooks/useMastersData";
import type { AssetCategory, RiskLevel } from "@/types/bmamms";

const CATEGORY_OPTIONS: AssetCategory[] = ["EQUIPMENT", "FURNITURE"];
const RISK_OPTIONS: RiskLevel[] = ["HIGH", "MEDIUM", "LOW"];

export function CatalogTab({
  catalogs,
  loading,
  canEdit,
  onCreate,
  onUpdate,
  onDelete,
}: {
  catalogs: CatalogWithStats[];
  loading: boolean;
  canEdit: boolean;
  onCreate: (input: CatalogInput) => Promise<void>;
  onUpdate: (catalogId: string, input: CatalogInput) => Promise<void>;
  onDelete: (catalogId: string) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<AssetCategory | "ALL">("ALL");
  const [risk, setRisk] = useState<RiskLevel | "ALL">("ALL");
  const [formTarget, setFormTarget] = useState<CatalogWithStats | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CatalogWithStats | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return catalogs.filter((row) => {
      if (category !== "ALL" && row.asset_category !== category) return false;
      if (risk !== "ALL" && row.default_risk_level !== risk) return false;
      if (!term) return true;
      return [row.equipment_name, row.generic_name, row.model_no, row.manufacturer]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [catalogs, category, risk, search]);

  const totalAssets = catalogs.reduce((sum, row) => sum + row.registered_assets, 0);
  const totalBreakdowns = catalogs.reduce((sum, row) => sum + row.breakdown_count, 0);

  return (
    <>
      <Card>
        <CardHeader
          title="Master equipment & furniture catalog"
          description="One row per model. Breakdown counts are historical tickets across every registered asset of the model."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{catalogs.length} models</Badge>
              <Badge tone="clinical">{totalAssets} assets</Badge>
              <Badge tone={totalBreakdowns > 0 ? "warning" : "success"}>{totalBreakdowns} breakdowns</Badge>
              {canEdit ? (
                <Button size="sm" onClick={() => setFormTarget("new")}>
                  + Add catalogue item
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
                placeholder="Search name, model, manufacturer…"
                className={`${inputClass} pl-9`}
                aria-label="Search catalogue"
              />
            </div>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as AssetCategory | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by category"
            >
              <option value="ALL">All categories</option>
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {humanizeEnum(option)}
                </option>
              ))}
            </select>
            <select
              value={risk}
              onChange={(event) => setRisk(event.target.value as RiskLevel | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by default risk"
            >
              <option value="ALL">All risk tiers</option>
              {RISK_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {RISK_LABELS[option]}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Stethoscope}
              title={loading ? "Loading catalogue…" : "No catalogue items match"}
              description={
                loading
                  ? "Loading the equipment catalogue from your hospital."
                  : "Adjust the filters, or add the first equipment/furniture model."
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Equipment / model</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Risk</th>
                    <th className="px-3 py-2.5 text-right">Lifespan</th>
                    <th className="px-3 py-2.5 text-right">Assets</th>
                    <th className="px-3 py-2.5 text-right">Breakdowns</th>
                    {canEdit ? <th className="px-3 py-2.5 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((row) => (
                    <tr key={row.catalog_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-800">{row.equipment_name}</p>
                        <p className="text-xs text-slate-500">
                          {[row.generic_name, row.model_no, row.manufacturer].filter(Boolean).join(" · ") || "Not set"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={row.asset_category === "EQUIPMENT" ? "clinical" : "neutral"}>
                          {humanizeEnum(row.asset_category)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={RISK_TONES[row.default_risk_level]}>{RISK_LABELS[row.default_risk_level]}</Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600">
                        {row.expected_lifespan_years ? `${row.expected_lifespan_years} yrs` : "Not set"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-700">{row.registered_assets}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span
                          className={`inline-flex min-w-7 justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                            row.breakdown_count > 0 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"
                          }`}
                          title="Historical breakdown tickets for registered assets of this model"
                        >
                          {row.breakdown_count}
                        </span>
                      </td>
                      {canEdit ? (
                        <td className="px-3 py-2.5">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setFormTarget(row)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-clinical-50 hover:text-clinical-700"
                              aria-label={`Edit ${row.equipment_name}`}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(row);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`Soft-delete ${row.equipment_name}`}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!canEdit ? (
            <Banner tone="info">
              This catalogue is read-only for your role. Editing is limited to Super Admin, Hospital Admin and
              Biomedical Engineer.
            </Banner>
          ) : null}
        </CardBody>
      </Card>

      {formTarget ? (
        <CatalogFormModal
          catalog={formTarget === "new" ? null : formTarget}
          onClose={() => setFormTarget(null)}
          onSubmit={async (input) => {
            if (formTarget === "new") {
              await onCreate(input);
            } else {
              await onUpdate(formTarget.catalog_id, input);
            }
            setFormTarget(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Soft-delete catalogue item?"
        message={
          <div className="space-y-2">
            <p>
              <strong>{deleteTarget?.equipment_name}</strong> will be hidden from new indents and the catalogue. Existing
              assets keep their link; no rows are hard-deleted.
            </p>
            {deleteTarget && deleteTarget.registered_assets > 0 ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {deleteTarget.registered_assets} registered asset(s) reference this model. Consider keeping the model
                visible for historical reliability reporting.
              </p>
            ) : null}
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
            await onDelete(deleteTarget.catalog_id);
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

function CatalogFormModal({
  catalog,
  onClose,
  onSubmit,
}: {
  catalog: CatalogWithStats | null;
  onClose: () => void;
  onSubmit: (input: CatalogInput) => Promise<void>;
}) {
  const [form, setForm] = useState<CatalogInput>({
    equipment_name: catalog?.equipment_name ?? "",
    generic_name: catalog?.generic_name ?? null,
    model_no: catalog?.model_no ?? null,
    manufacturer: catalog?.manufacturer ?? null,
    asset_category: catalog?.asset_category ?? "EQUIPMENT",
    default_risk_level: catalog?.default_risk_level ?? "MEDIUM",
    expected_lifespan_years: catalog?.expected_lifespan_years ?? null,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.equipment_name.trim()) {
      setError("Equipment name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        ...form,
        equipment_name: form.equipment_name.trim(),
        generic_name: form.generic_name?.trim() || null,
        model_no: form.model_no?.trim() || null,
        manufacturer: form.manufacturer?.trim() || null,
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
      title={catalog ? "Edit catalogue item" : "Add catalogue item"}
      description="Equipment and furniture only. Consumables are excluded."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="catalog-form" loading={saving}>
            {catalog ? "Save changes" : "Add item"}
          </Button>
        </>
      }
    >
      <form id="catalog-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <Field label="Equipment name" required htmlFor="catalog-name">
          <input
            id="catalog-name"
            value={form.equipment_name}
            onChange={(event) => setForm((prev) => ({ ...prev, equipment_name: event.target.value }))}
            className={inputClass}
            placeholder="e.g. Voluson S8 ultrasound"
            required
          />
        </Field>
        <FormGrid>
          <Field label="Generic name" htmlFor="catalog-generic">
            <input
              id="catalog-generic"
              value={form.generic_name ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, generic_name: event.target.value || null }))}
              className={inputClass}
              placeholder="e.g. Ultrasound scanner"
            />
          </Field>
          <Field label="Model number" htmlFor="catalog-model">
            <input
              id="catalog-model"
              value={form.model_no ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, model_no: event.target.value || null }))}
              className={inputClass}
              placeholder="e.g. S8"
            />
          </Field>
          <Field label="Manufacturer" htmlFor="catalog-manufacturer">
            <input
              id="catalog-manufacturer"
              value={form.manufacturer ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, manufacturer: event.target.value || null }))}
              className={inputClass}
              placeholder="e.g. GE HealthCare"
            />
          </Field>
          <Field label="Expected lifespan (years)" htmlFor="catalog-life">
            <input
              id="catalog-life"
              type="number"
              min={0}
              max={50}
              value={form.expected_lifespan_years ?? ""}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  expected_lifespan_years: event.target.value ? Number(event.target.value) : null,
                }))
              }
              className={inputClass}
              placeholder="e.g. 10"
            />
          </Field>
          <Field label="Category" required htmlFor="catalog-category">
            <select
              id="catalog-category"
              value={form.asset_category}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, asset_category: event.target.value as AssetCategory }))
              }
              className={selectClass}
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {humanizeEnum(option)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Default risk level"
            required
            htmlFor="catalog-risk"
            hint="Drives the default PM rate when an asset is registered."
          >
            <select
              id="catalog-risk"
              value={form.default_risk_level}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, default_risk_level: event.target.value as RiskLevel }))
              }
              className={selectClass}
            >
              {RISK_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {RISK_LABELS[option]}
                </option>
              ))}
            </select>
          </Field>
        </FormGrid>
      </form>
    </Modal>
  );
}
