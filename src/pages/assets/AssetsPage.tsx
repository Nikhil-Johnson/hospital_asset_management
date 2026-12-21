import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Boxes,
  Download,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAssetsData, type AssetWithRefs } from "@/hooks/useAssetsData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, inputClass, selectClass } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { OPERATIONAL_LABELS, RISK_LABELS, RISK_TONES, STATUS_TONES } from "@/lib/display";
import { formatCurrency } from "@/lib/format";
import { AssetDetailModal } from "@/pages/assets/AssetDetailModal";
import { RegisterAssetModal } from "@/pages/assets/RegisterAssetModal";
import { BulkImportModal } from "@/pages/assets/BulkImportModal";
import type { OperationalStatus, RiskLevel } from "@/types/bmamms";

const RISK_OPTIONS: RiskLevel[] = ["HIGH", "MEDIUM", "LOW"];
const STATUS_OPTIONS: OperationalStatus[] = [
  "ACTIVE",
  "UNDER_MAINTENANCE",
  "EXTERNAL_SERVICE",
  "CONDEMNED",
  "DISPOSED",
];

export function AssetsPage() {
  const { appUser, role, hospitalId } = useAuth();
  const data = useAssetsData(hospitalId, appUser);

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState<RiskLevel | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<OperationalStatus | "ALL">("ALL");
  const [selected, setSelected] = useState<AssetWithRefs | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const canRegister = role === "BME_STAFF" || role === "BME_ENGINEER";
  const canVerify = role === "BME_ENGINEER";

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.assets.filter((asset) => {
      if (departmentFilter !== "ALL" && asset.current_department_id !== departmentFilter) return false;
      if (riskFilter !== "ALL" && asset.risk_level !== riskFilter) return false;
      if (statusFilter !== "ALL" && asset.operational_status !== statusFilter) return false;
      if (!term) return true;
      return [
        asset.permanent_asset_code,
        asset.catalog?.equipment_name,
        asset.catalog?.model_no,
        asset.catalog?.manufacturer,
        asset.serial_number,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [data.assets, departmentFilter, riskFilter, search, statusFilter]);

  const stats = useMemo(() => {
    return {
      total: data.assets.length,
      active: data.assets.filter((asset) => asset.operational_status === "ACTIVE").length,
      unverified: data.assets.filter((asset) => !asset.is_verified).length,
      highRisk: data.assets.filter((asset) => asset.risk_level === "HIGH").length,
    };
  }, [data.assets]);

  function canDelete(asset: AssetWithRefs): boolean {
    if (role === "BME_ENGINEER" && !asset.is_verified) return true;
    if (role === "SUPER_ADMIN" && asset.is_verified) return true;
    return false;
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-stone-900">Central Asset Registry</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Register stock-in, print QR labels, verify records and import legacy Excel/CSV stock.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void data.refresh()}
            disabled={data.loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          {canRegister ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<Upload className="size-3.5" aria-hidden="true" />}
                onClick={() => setBulkOpen(true)}
              >
                Bulk import
              </Button>
              <Button size="sm" icon={<Plus className="size-3.5" aria-hidden="true" />} onClick={() => setRegisterOpen(true)}>
                Register asset
              </Button>
            </>
          ) : null}
        </div>
      </header>

      {data.error ? (
        <Banner tone="danger" title="Asset registry could not be loaded">
          {data.error}
        </Banner>
      ) : null}
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="grid grid-cols-1 border-y border-stone-200 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 sm:grid-cols-4">
        <SummaryTile label="Registered assets" value={stats.total} hint="Soft-deleted rows excluded" />
        <SummaryTile label="Active" value={stats.active} hint="Operational status ACTIVE" />
        <SummaryTile label="Unverified" value={stats.unverified} hint="Awaiting BME verification" tone="warning" />
        <SummaryTile label="High risk" value={stats.highRisk} hint="4 PM visits per month" tone="danger" />
      </div>

      <Card>
        <CardHeader
          title="Asset register"
          description={
            role === "DEPT_HOD" || role === "DEPT_USER" || role === "TECHNICIAN"
              ? "Department-scoped view of your custodian assets."
              : "Hospital-wide register. Search by permanent code, equipment name or serial number."
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{filtered.length} shown</Badge>
              <Badge tone="clinical">{data.assets.length} total</Badge>
            </div>
          }
        />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[230px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search permanent code, equipment, manufacturer or serial…"
                className={`${inputClass} pl-9`}
                aria-label="Search assets"
              />
            </div>
            <select
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
              className={`${selectClass} w-auto`}
              aria-label="Filter by department"
            >
              <option value="ALL">All departments</option>
              {data.departments.map((department) => (
                <option key={department.department_id} value={department.department_id}>
                  {department.dept_name}
                </option>
              ))}
            </select>
            <select
              value={riskFilter}
              onChange={(event) => setRiskFilter(event.target.value as RiskLevel | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by risk level"
            >
              <option value="ALL">All risk levels</option>
              {RISK_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {RISK_LABELS[option]}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as OperationalStatus | "ALL")}
              className={`${selectClass} w-auto`}
              aria-label="Filter by operational status"
            >
              <option value="ALL">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {OPERATIONAL_LABELS[option]}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title={data.loading ? "Loading asset register…" : "No assets match"}
              description={
                data.loading
                  ? "Reading assets with your role scope."
                  : canRegister
                    ? "Register a new asset or bulk-import legacy stock to populate the register."
                    : "Adjust the filters or ask BME staff to register the asset."
              }
              action={
                canRegister && data.assets.length === 0 ? (
                  <Button size="sm" onClick={() => setRegisterOpen(true)}>
                    Register the first asset
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Asset</th>
                    <th className="px-3 py-2.5">Department / location</th>
                    <th className="px-3 py-2.5">Serial</th>
                    <th className="px-3 py-2.5">Risk</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Verified</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((asset) => (
                    <tr key={asset.asset_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setSelected(asset)}
                          className="text-left font-mono text-xs font-bold text-clinical-700 hover:underline"
                        >
                          {asset.permanent_asset_code}
                        </button>
                        <p className="mt-0.5 font-semibold text-slate-800">{asset.catalog?.equipment_name ?? "—"}</p>
                        <p className="text-[11px] text-slate-500">
                          {[asset.catalog?.manufacturer, asset.catalog?.model_no].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        <p>{asset.department?.dept_name ?? "—"}</p>
                        <p className="text-[11px] text-slate-500">
                          {asset.location
                            ? [asset.location.building_name, asset.location.room_ward_name].filter(Boolean).join(" · ")
                            : "No location"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">{asset.serial_number ?? "—"}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone={RISK_TONES[asset.risk_level]}>{RISK_LABELS[asset.risk_level]}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={STATUS_TONES[asset.operational_status]}>
                          {OPERATIONAL_LABELS[asset.operational_status]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        {asset.is_verified ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <BadgeCheck className="size-3.5" aria-hidden="true" />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <ShieldAlert className="size-3.5" aria-hidden="true" />
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Button size="sm" variant="secondary" onClick={() => setSelected(asset)}>
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            <Download className="mt-0.5 size-3.5 shrink-0 text-clinical-600" aria-hidden="true" />
            <span>
              Asset detail includes the printable QR sticker, coverage badges and custom attributes. Total purchase
              value in the current view:{" "}
              <strong className="text-slate-700">
                {formatCurrency(filtered.reduce((sum, asset) => sum + (asset.purchase_cost ?? 0), 0))}
              </strong>
              .
            </span>
          </div>
        </CardBody>
      </Card>

      {!canRegister ? (
        <Banner tone="info" title="Read-only register">
          Registration and bulk import are limited to BME_STAFF and BME_ENGINEER. Verification and soft-delete follow
          the role gate described in the asset detail.
        </Banner>
      ) : null}

      {selected ? (
        <AssetDetailModal
          asset={selected}
          customFields={data.customFields}
          canVerify={canVerify && !selected.is_verified}
          canDelete={canDelete(selected)}
          onVerify={async (assetId) => {
            await data.verifyAsset(assetId);
            setSelected(null);
            setFeedback({ tone: "success", message: "Asset verified and verified_by recorded." });
          }}
          onDelete={async (assetId) => {
            await data.softDeleteAsset(assetId);
            setSelected(null);
            setFeedback({ tone: "success", message: "Asset soft-deleted. It is hidden from the register and dashboards." });
          }}
          onClose={() => setSelected(null)}
        />
      ) : null}

      {registerOpen && appUser ? (
        <RegisterAssetModal
          appUser={appUser}
          catalogs={data.catalogs}
          departments={data.departments}
          locations={data.locations}
          vendors={data.vendors}
          customFields={data.customFields}
          indentOptions={data.indentOptions}
          onClose={() => setRegisterOpen(false)}
          onSubmit={async (input) => {
            const asset = await data.registerAsset(input);
            setRegisterOpen(false);
            setFeedback({
              tone: "success",
              message: `${asset.permanent_asset_code} registered. PM schedules were generated by the database trigger.`,
            });
          }}
        />
      ) : null}

      {bulkOpen ? (
        <BulkImportModal
          catalogs={data.catalogs}
          departments={data.departments}
          vendors={data.vendors}
          locations={data.locations}
          onClose={() => setBulkOpen(false)}
          onImport={async (rows) => {
            await data.bulkRegister(rows);
            setBulkOpen(false);
            setFeedback({
              tone: "success",
              message: `${rows.length} asset(s) imported. Each received an immutable permanent code and PM schedules.`,
            });
          }}
        />
      ) : null}
    </div>
  );
}
