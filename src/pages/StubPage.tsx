import { Link } from "react-router-dom";
import { ArrowRight, CircleDashed, Compass } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { NAV_ITEMS, type NavKey } from "@/config/navigation";

const STUB_FEATURES: Record<Exclude<NavKey, "dashboard">, string[]> = {
  masters: [
    "Equipment catalogue with category, model, lifespan and default risk level",
    "Vendor / agency master split by MANUFACTURER, SUPPLIER, AMC_SERVICE_AGENCY, CALIBRATION_LAB",
    "Dynamic custom-field definitions stored as JSONB on the asset",
  ],
  procurement: [
    "Indent chain: PENDING_HOD → PENDING_PRINCIPAL → APPROVED_FOR_PURCHASE → PO_UPLOADED → FULFILLED",
    "Purchase order upload to the private bmamms-documents bucket with signed URLs",
    "Milestone payments with per-row payment_status",
  ],
  assets: [
    "Asset registry with immutable permanent_asset_code and QR label",
    "Risk level, PM frequency, warranty / AMC-CMC and calibration cycles",
    "Trigger-generated PM rows appear after insert — never created manually",
  ],
  transfers: [
    "Two-way HOD handover / receipt (PENDING_HANDOVER → PENDING_RECEIPT → COMPLETED)",
    "Location and department movement without touching permanent_asset_code",
    "Condemnation workflow: PENDING_APPROVAL → CONDEMNED → DISPOSED",
  ],
  pm: [
    "Schedule grid from trigger-generated rows with 7/14/21/28-day spacing",
    "PM log capture with checklist JSON, fault detection and ticket escalation",
    "Overdue and ESCALATED_TO_BREAKDOWN handling",
  ],
  tickets: [
    "Breakdown ticket lifecycle: OPEN → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED",
    "Vendor follow-up notes, downtime hours and gate-pass linkage",
    "Priority triage: CRITICAL / HIGH / NORMAL",
  ],
  calibration: [
    "Calibration certificates with next_due_date tracking",
    "VALID / DUE_SOON / OVERDUE badge sweep",
    "Certificate PDF storage under {hospital_id}/calibration_records/",
  ],
  spares: [
    "Append-only stock ledger — stock only moves through spare_transactions",
    "ISSUED_TO_TICKET validation errors surfaced as field-level messages",
    "Reorder-level alerts written by the trigger for BME_ENGINEER",
  ],
  utilization: [
    "Shift-level logs (MORNING / EVENING / NIGHT / FULL_DAY)",
    "Unique per asset + date + shift, no patient data by design",
    "Operating hours and case/scan counts for utilisation KPIs",
  ],
  reports: [
    "Cross-module KPI dashboards with recharts",
    "XLSX export via SheetJS and PDF export via jsPDF",
    "Hospital-wide vs department-scoped report presets",
  ],
  settings: [
    "Users, departments and building/location masters",
    "Custom field definitions and role assignment",
    "Read-only audit trail, paginated by created_at desc",
  ],
};

export function StubPage({ navKey }: { navKey: NavKey }) {
  const item = NAV_ITEMS.find((entry) => entry.key === navKey);
  if (!item) return null;

  const Icon = item.icon;
  const features = navKey === "dashboard" ? [] : STUB_FEATURES[navKey];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="grid size-12 place-items-center rounded-xl bg-clinical-50 text-clinical-700 ring-1 ring-inset ring-clinical-100">
            <Icon className="size-6" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-slate-900">{item.label}</h1>
              <Badge tone="clinical">Stage {item.stage}</Badge>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">{item.description}</p>
          </div>
        </div>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:border-clinical-300 hover:text-clinical-700"
        >
          Dashboard
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </header>

      <Card>
        <CardHeader
          title={`Ready for Stage ${item.stage}`}
          description="Routing, guards and the shared shell are live. Module UI is intentionally not built in Stage 2."
          action={<Badge tone="neutral">Planned</Badge>}
        />
        <CardBody>
          <ul className="grid gap-3 sm:grid-cols-3">
            {features.map((feature) => (
              <li key={feature} className="flex gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-3 text-sm text-slate-600">
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-clinical-600" aria-hidden="true" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <Compass className="size-5 text-clinical-600" aria-hidden="true" />
          <span>
            Route <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">{item.path}</code> is
            registered in <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">src/config/navigation.ts</code>.
            Stage {item.stage} replaces this stub with the real page — no route changes required.
          </span>
        </CardBody>
      </Card>
    </div>
  );
}
