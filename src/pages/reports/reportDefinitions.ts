import { type HospitalRow } from "@/types/bmamms";
import { formatCount } from "@/lib/display";
import {
  Activity,
  ArrowLeftRight,
  Boxes,
  CalendarCheck,
  ClipboardList,
  Gauge,
  PackageSearch,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { ReportsData } from "@/hooks/useReportsData";
import { changedFieldCount } from "@/lib/audit";
import {
  AMC_LABELS,
  labelOrHumanize,
  DECOMMISSION_LABELS,
  FUNDING_LABELS,
  GATE_PASS_PURPOSE_LABELS,
  GATE_PASS_STATUS_LABELS,
  INDENT_LABELS,
  OPERATIONAL_LABELS,
  RISK_LABELS,
  SHIFT_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  TRANSFER_LABELS,
} from "@/lib/display";
import {
  expiryState,
  formatCurrency,
  formatDate,
  formatDateTime,
  todayIso,
} from "@/lib/format";
import type { AssetRow, IndentStatus, RiskLevel, TicketPriority } from "@/types/bmamms";

export type ReportCategory = "Assets" | "Procurement" | "Maintenance" | "Inventory" | "Governance";

export type ReportKpi = {
  label: string;
  value: string | number;
  hint: string;
  tone?: "clinical" | "warning" | "danger" | "success" | "neutral";
};

export type ReportColumn = {
  key: string;
  label: string;
  align?: "left" | "right";
  weight?: number;
};

export type ReportChartSpec = {
  kind: "bar" | "stackedBar" | "line" | "area" | "pie";
  data: Array<Record<string, string | number>>;
  xKey: string;
  series: Array<{ key: string; label: string; color: string }>;
};

export type ReportResult = {
  kpis: ReportKpi[];
  chart: ReportChartSpec | null;
  columns: ReportColumn[];
  rows: Array<Record<string, string | number>>;
  note?: string;
  pdfSections?: { title: string; rows: ReportResult["rows"] }[];
};

export type ReportDefinition = {
  code: string;
  title: string;
  description: string;
  category: ReportCategory;
  icon: LucideIcon;
  build: (data: ReportsData) => ReportResult;
};

const COLORS = {
  clinical: "#0f766e",
  sky: "#0284c7",
  amber: "#d97706",
  rose: "#e11d48",
  violet: "#7c3aed",
  slate: "#64748b",
  emerald: "#059669",
};

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function departmentName(data: ReportsData, departmentId: string | null): string {
  if (!departmentId) return "Unassigned";
  return data.maps.department.get(departmentId)?.dept_name ?? "Unassigned";
}

function catalogName(data: ReportsData, catalogId: string): string {
  return data.maps.catalog.get(catalogId)?.equipment_name ?? "Not set";
}

function assetLabel(data: ReportsData, assetId: string): string {
  const asset = data.maps.asset.get(assetId);
  if (!asset) return "Not set";
  return `${asset.permanent_asset_code} · ${catalogName(data, asset.catalog_id)}`;
}

function percent(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 100);
}

function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const target = new Date(`${date}T23:59:59`).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / 86_400_000);
}

function daysSince(iso: string): number {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 0;
  return Math.max(0, Math.round((Date.now() - then) / 86_400_000));
}

function pmRate(asset: AssetRow): number {
  return (
    asset.pm_frequency_per_month ??
    (asset.risk_level === "HIGH" ? 4 : asset.risk_level === "MEDIUM" ? 2 : 1)
  );
}

function lastMonthKeys(count: number): string[] {
  const keys: string[] = [];
  const base = new Date();
  base.setDate(1);
  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(base.getFullYear(), base.getMonth() - index, 1);
    keys.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

function monthLabel(key: string): string {
  const [year, month] = key.split("-");
  return `${MONTH_NAMES[Number(month) - 1] ?? month} ${year}`;
}

function calibrationState(date: string | null): string {
  const days = daysUntil(date);
  if (days === null) return "No due date";
  if (days < 0) return "Overdue";
  if (days <= 30) return "Due Soon";
  return "Valid";
}

function countBy<T>(rows: T[], key: (row: T) => string): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const value = key(row);
    map.set(value, (map.get(value) ?? 0) + 1);
  }
  return map;
}

/* ── RPT-01 ──────────────────────────────────────────────────────────────── */

const assetRegister: ReportDefinition = {
  code: "RPT-01",
  title: "Asset Register & Valuation",
  description: "Every live asset with department, category, risk, status, purchase value and verification state.",
  category: "Assets",
  icon: Boxes,
  build: (data) => {
    const totalValue = data.assets.reduce((sum, asset) => sum + (asset.purchase_cost ?? 0), 0);
    const active = data.assets.filter((asset) => asset.operational_status === "ACTIVE").length;
    const unverified = data.assets.filter((asset) => !asset.is_verified).length;

    const byDepartment = new Map<string, { EQUIPMENT: number; FURNITURE: number }>();
    for (const asset of data.assets) {
      const entry = byDepartment.get(asset.current_department_id) ?? { EQUIPMENT: 0, FURNITURE: 0 };
      entry[asset.asset_category] += 1;
      byDepartment.set(asset.current_department_id, entry);
    }

    return {
      kpis: [
        { label: "Assets tracked", value: data.assets.length, hint: `${active} active`, tone: "clinical" },
        {
          label: "Purchase value",
          value: formatCurrency(totalValue),
          hint: "Sum of purchase cost",
          tone: "success",
        },
        {
          label: "Unverified",
          value: unverified,
          hint: "Pending biomedical verification",
          tone: unverified > 0 ? "warning" : "neutral",
        },
        {
          label: "Departments",
          value: new Set(data.assets.map((asset) => asset.current_department_id)).size,
          hint: "Custodian departments",
          tone: "neutral",
        },
      ],
      chart: {
        kind: "stackedBar",
        xKey: "name",
        data: Array.from(byDepartment.entries())
          .map(([departmentId, counts]) => ({
            name: departmentName(data, departmentId),
            Equipment: counts.EQUIPMENT,
            Furniture: counts.FURNITURE,
          }))
          .sort((a, b) => b.Equipment + b.Furniture - (a.Equipment + a.Furniture)),
        series: [
          { key: "Equipment", label: "Equipment", color: COLORS.clinical },
          { key: "Furniture", label: "Furniture", color: COLORS.amber },
        ],
      },
      columns: [
        { key: "code", label: "Asset code", weight: 1.1 },
        { key: "item", label: "Equipment", weight: 1.6 },
        { key: "department", label: "Department", weight: 1 },
        { key: "category", label: "Category" },
        { key: "risk", label: "Risk" },
        { key: "status", label: "Status", weight: 1.1 },
        { key: "cost", label: "Purchase cost", align: "right", weight: 1.1 },
        { key: "installed", label: "Installed", weight: 1 },
        { key: "verified", label: "Verified" },
      ],
      rows: data.assets.map((asset) => ({
        code: asset.permanent_asset_code,
        item: catalogName(data, asset.catalog_id),
        department: departmentName(data, asset.current_department_id),
        category: asset.asset_category === "EQUIPMENT" ? "Equipment" : "Furniture",
        risk: RISK_LABELS[asset.risk_level],
        status: OPERATIONAL_LABELS[asset.operational_status],
        cost: formatCurrency(asset.purchase_cost),
        installed: asset.installation_date ? formatDate(asset.installation_date) : "Not set",
        verified: asset.is_verified ? "Yes" : "No",
      })),
      note: "Permanent asset codes are immutable. Removed assets are excluded.",
    };
  },
};

/* ── RPT-02 ──────────────────────────────────────────────────────────────── */

const riskCoverage: ReportDefinition = {
  code: "RPT-02",
  title: "Asset Risk & PM Coverage",
  description: "Risk mix, planned preventive-maintenance load and calibration coverage per risk band.",
  category: "Assets",
  icon: ShieldAlert,
  build: (data) => {
    const risks: RiskLevel[] = ["HIGH", "MEDIUM", "LOW"];
    const groups = new Map<RiskLevel, AssetRow[]>(risks.map((risk) => [risk, []]));
    for (const asset of data.assets) groups.get(asset.risk_level)?.push(asset);

    const plannedVisits = data.assets.reduce((sum, asset) => sum + pmRate(asset), 0);
    const highRisk = groups.get("HIGH") ?? [];
    const highUnverified = highRisk.filter((asset) => !asset.is_verified).length;
    const calibrationAssets = data.assets.filter((asset) => asset.calibration_required).length;

    return {
      kpis: [
        {
          label: "High-risk assets",
          value: highRisk.length,
          hint: `${percent(highRisk.length, data.assets.length)}% of the register`,
          tone: "neutral",
        },
        {
          label: "Planned PM visits",
          value: plannedVisits,
          hint: "Per month from risk / explicit frequency",
          tone: "clinical",
        },
        {
          label: "Calibration tracked",
          value: calibrationAssets,
          hint: "Calibration required",
          tone: "neutral",
        },
        {
          label: "High-risk unverified",
          value: highUnverified,
          hint: "Verification gap on critical equipment",
          tone: highUnverified > 0 ? "warning" : "success",
        },
      ],
      chart: {
        kind: "pie",
        xKey: "name",
        data: risks.map((risk) => ({
          name: RISK_LABELS[risk],
          value: (groups.get(risk) ?? []).length,
        })),
        series: [{ key: "value", label: "Assets", color: COLORS.clinical }],
      },
      columns: [
        { key: "risk", label: "Risk band", weight: 1.2 },
        { key: "assets", label: "Assets", align: "right" },
        { key: "active", label: "Active", align: "right" },
        { key: "maintenance", label: "Under Maintenance", align: "right", weight: 1.3 },
        { key: "pm", label: "PM visits / month", align: "right", weight: 1.3 },
        { key: "calibration", label: "Calibration tracked", align: "right", weight: 1.3 },
        { key: "unverified", label: "Unverified", align: "right" },
      ],
      rows: risks.map((risk) => {
        const assets = groups.get(risk) ?? [];
        return {
          risk: RISK_LABELS[risk],
          assets: assets.length,
          active: assets.filter((asset) => asset.operational_status === "ACTIVE").length,
          maintenance: assets.filter((asset) => asset.operational_status === "UNDER_MAINTENANCE").length,
          pm: assets.reduce((sum, asset) => sum + pmRate(asset), 0),
          calibration: assets.filter((asset) => asset.calibration_required).length,
          unverified: assets.filter((asset) => !asset.is_verified).length,
        };
      }),
      note: "When monthly PM frequency is unset, the defaults are 4 visits for High risk, 2 for Medium and 1 for Low.",
    };
  },
};

/* ── RPT-03 ──────────────────────────────────────────────────────────────── */

const INDENT_ORDER: IndentStatus[] = [
  "PENDING_HOD",
  "PENDING_PRINCIPAL",
  "APPROVED_FOR_PURCHASE",
  "PO_UPLOADED",
  "FULFILLED",
  "REJECTED",
];

const indentPipeline: ReportDefinition = {
  code: "RPT-03",
  title: "Indent Pipeline & Approval Age",
  description: "Procurement request funnel with funding source, estimated value and age since raising.",
  category: "Procurement",
  icon: ClipboardList,
  build: (data) => {
    const counts = countBy(data.indents, (indent) => indent.status);
    const pending = data.indents.filter(
      (indent) => indent.status === "PENDING_HOD" || indent.status === "PENDING_PRINCIPAL",
    ).length;
    const approvedValue = data.indents
      .filter((indent) =>
        ["APPROVED_FOR_PURCHASE", "PO_UPLOADED", "FULFILLED"].includes(indent.status),
      )
      .reduce((sum, indent) => sum + (indent.approx_cost ?? 0), 0);
    const rejected = counts.get("REJECTED") ?? 0;

    return {
      kpis: [
        { label: "Indents raised", value: data.indents.length, hint: "All non-deleted indents", tone: "clinical" },
        {
          label: "Awaiting review",
          value: pending,
          hint: "Pending HOD Review + Pending Principal Approval",
          tone: pending > 0 ? "warning" : "success",
        },
        {
          label: "Approved value",
          value: formatCurrency(approvedValue),
          hint: "Approved for Purchase, PO Uploaded or Fulfilled",
          tone: "success",
        },
        {
          label: "Rejected",
          value: rejected,
          hint: "With rejection remarks",
          tone: "neutral",
        },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: INDENT_ORDER.map((status) => ({
          name: INDENT_LABELS[status],
          Indents: counts.get(status) ?? 0,
        })),
        series: [{ key: "Indents", label: "Indents", color: COLORS.sky }],
      },
      columns: [
        { key: "indent", label: "Indent no", weight: 1.1 },
        { key: "department", label: "Department" },
        { key: "item", label: "Catalogue item", weight: 1.6 },
        { key: "quantity", label: "Qty", align: "right" },
        { key: "funding", label: "Funding", weight: 1.1 },
        { key: "cost", label: "Approx cost", align: "right", weight: 1.1 },
        { key: "status", label: "Status", weight: 1.1 },
        { key: "raised", label: "Raised", weight: 1 },
        { key: "age", label: "Age (days)", align: "right" },
      ],
      rows: data.indents.map((indent) => ({
        indent: indent.indent_no,
        department: departmentName(data, indent.department_id),
        item: catalogName(data, indent.catalog_id),
        quantity: indent.quantity,
        funding: FUNDING_LABELS[indent.funding_category] ?? indent.funding_category,
        cost: formatCurrency(indent.approx_cost),
        status: INDENT_LABELS[indent.status],
        raised: formatDate(indent.created_at),
        age: daysSince(indent.created_at),
      })),
      note: "The HOD forwards the indent to the Principal for approval before purchasing.",
    };
  },
};

/* ── RPT-04 ──────────────────────────────────────────────────────────────── */

const poSpend: ReportDefinition = {
  code: "RPT-04",
  title: "PO Spend & Payment Milestones",
  description: "Purchase order value against recorded milestone payments, with outstanding balance per PO.",
  category: "Procurement",
  icon: Wallet,
  build: (data) => {
    const indentMap = new Map(data.indents.map((indent) => [indent.indent_id, indent]));
    const paidByPo = new Map<string, number>();
    const milestonesByPo = new Map<string, number>();
    for (const payment of data.payments) {
      paidByPo.set(payment.po_id, (paidByPo.get(payment.po_id) ?? 0) + payment.amount_paid);
      milestonesByPo.set(payment.po_id, (milestonesByPo.get(payment.po_id) ?? 0) + 1);
    }

    const poValue = data.purchaseOrders.reduce((sum, po) => sum + po.total_amount, 0);
    const paidValue = data.purchaseOrders.reduce((sum, po) => sum + (paidByPo.get(po.po_id) ?? 0), 0);
    const outstanding = Math.max(0, poValue - paidValue);

    return {
      kpis: [
        { label: "Purchase orders", value: data.purchaseOrders.length, hint: "Unique PO numbers", tone: "clinical" },
        { label: "PO value", value: formatCurrency(poValue), hint: "Total purchase order amount", tone: "neutral" },
        { label: "Paid to date", value: formatCurrency(paidValue), hint: "Sum of milestones", tone: "success" },
        {
          label: "Outstanding",
          value: formatCurrency(outstanding),
          hint: "PO value less payments",
          tone: outstanding > 0 ? "warning" : "success",
        },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: [...data.purchaseOrders]
          .sort((a, b) => b.total_amount - a.total_amount)
          .slice(0, 8)
          .map((po) => ({
            name: po.po_number,
            "PO value": po.total_amount,
            Paid: paidByPo.get(po.po_id) ?? 0,
          })),
        series: [
          { key: "PO value", label: "PO value", color: COLORS.sky },
          { key: "Paid", label: "Paid", color: COLORS.emerald },
        ],
      },
      columns: [
        { key: "po", label: "PO number", weight: 1.1 },
        { key: "vendor", label: "Vendor", weight: 1.4 },
        { key: "indent", label: "Indent", weight: 1.1 },
        { key: "date", label: "PO date", weight: 1 },
        { key: "value", label: "PO value", align: "right", weight: 1.1 },
        { key: "paid", label: "Paid", align: "right", weight: 1.1 },
        { key: "balance", label: "Outstanding", align: "right", weight: 1.1 },
        { key: "milestones", label: "Milestones", align: "right" },
      ],
      rows: [...data.purchaseOrders]
        .sort((a, b) => b.po_date.localeCompare(a.po_date))
        .map((po) => {
          const paid = paidByPo.get(po.po_id) ?? 0;
          return {
            po: po.po_number,
            vendor: data.maps.vendor.get(po.vendor_id)?.vendor_name ?? "Not set",
            indent: indentMap.get(po.indent_id)?.indent_no ?? "Not set",
            date: formatDate(po.po_date),
            value: formatCurrency(po.total_amount),
            paid: formatCurrency(paid),
            balance: formatCurrency(Math.max(0, po.total_amount - paid)),
            milestones: milestonesByPo.get(po.po_id) ?? 0,
          };
        }),
      note: "Payment status applies to each milestone. Outstanding is computed from recorded amounts.",
    };
  },
};

/* ── RPT-05 ──────────────────────────────────────────────────────────────── */

const EXPIRY_SERIES = [
  { key: "Expired", label: "Expired", color: COLORS.rose },
  { key: "Due Soon", label: "Due within 60 days", color: COLORS.amber },
  { key: "Valid", label: "Valid", color: COLORS.emerald },
  { key: "Not set", label: "Not set", color: COLORS.slate },
];

function expiryBucket(date: string | null): keyof typeof expiryBucketLabels {
  const state = expiryState(date);
  return state === "expired" ? "Expired" : state === "soon" ? "Due Soon" : state === "valid" ? "Valid" : "Not set";
}

const expiryBucketLabels = {
  Expired: "Expired",
  "Due Soon": "Due Soon",
  Valid: "Valid",
  "Not set": "Not set",
} as const;

function emptyExpiryCounts(): Record<string, number> {
  return { Expired: 0, "Due Soon": 0, Valid: 0, "Not set": 0 };
}

const warrantyCoverage: ReportDefinition = {
  code: "RPT-05",
  title: "Warranty, AMC & Insurance Expiry",
  description: "Coverage health across warranty, AMC/CMC and insurance, highlighting anything expiring in 60 days.",
  category: "Assets",
  icon: ShieldCheck,
  build: (data) => {
    const warranty = emptyExpiryCounts();
    const amc = emptyExpiryCounts();
    const insurance = emptyExpiryCounts();
    const soonAssets = new Set<string>();
    const expiredAssets = new Set<string>();

    for (const asset of data.assets) {
      const warrantyBucket = expiryBucket(asset.warranty_end_date);
      warranty[warrantyBucket] += 1;
      const amcBucket =
        asset.amc_cmc_type === "NONE" ? "Not set" : expiryBucket(asset.amc_cmc_end_date);
      amc[amcBucket] += 1;
      const insuranceBucket = expiryBucket(asset.insurance_expiry_date);
      insurance[insuranceBucket] += 1;

      for (const bucket of [warrantyBucket, amcBucket, insuranceBucket]) {
        if (bucket === "Due Soon") soonAssets.add(asset.asset_id);
        if (bucket === "Expired") expiredAssets.add(asset.asset_id);
      }
    }

    const amcCovered = data.assets.filter((asset) => asset.amc_cmc_type !== "NONE").length;

    return {
      kpis: [
        {
          label: "Expiring in 60 days",
          value: soonAssets.size,
          hint: "Warranty, AMC/CMC or insurance",
          tone: soonAssets.size > 0 ? "warning" : "success",
        },
        {
          label: "Expired cover",
          value: expiredAssets.size,
          hint: "At least one coverage date in the past",
          tone: expiredAssets.size > 0 ? "danger" : "success",
        },
        {
          label: "AMC / CMC covered",
          value: amcCovered,
          hint: "Warranty, AMC or CMC coverage",
          tone: "clinical",
        },
        {
          label: "No AMC / CMC",
          value: data.assets.length - amcCovered,
          hint: "No service contract recorded",
          tone: "neutral",
        },
      ],
      chart: {
        kind: "stackedBar",
        xKey: "name",
        data: [
          { name: "Warranty", ...warranty },
          { name: "AMC / CMC", ...amc },
          { name: "Insurance", ...insurance },
        ],
        series: EXPIRY_SERIES,
      },
      columns: [
        { key: "code", label: "Asset code", weight: 1.1 },
        { key: "item", label: "Equipment", weight: 1.5 },
        { key: "department", label: "Department" },
        { key: "warranty", label: "Warranty end", weight: 1.1 },
        { key: "warrantyState", label: "Warranty", weight: 0.9 },
        { key: "amc", label: "AMC / CMC", weight: 1.1 },
        { key: "amcState", label: "Contract", weight: 0.9 },
        { key: "insurance", label: "Insurance end", weight: 1.1 },
        { key: "insuranceState", label: "Insurance", weight: 0.9 },
      ],
      rows: data.assets.map((asset) => ({
        code: asset.permanent_asset_code,
        item: catalogName(data, asset.catalog_id),
        department: departmentName(data, asset.current_department_id),
        warranty: asset.warranty_end_date ? formatDate(asset.warranty_end_date) : "Not set",
        warrantyState: expiryBucket(asset.warranty_end_date),
        amc:
          asset.amc_cmc_type === "NONE"
            ? "Not set"
            : `${AMC_LABELS[asset.amc_cmc_type]} · ${asset.amc_cmc_end_date ? formatDate(asset.amc_cmc_end_date) : "no end date"}`,
        amcState: asset.amc_cmc_type === "NONE" ? "Not set" : expiryBucket(asset.amc_cmc_end_date),
        insurance: asset.insurance_expiry_date ? formatDate(asset.insurance_expiry_date) : "Not set",
        insuranceState: expiryBucket(asset.insurance_expiry_date),
      })),
      note: "Due Soon = within 60 days of the report date. Dates are checked in your browser.",
    };
  },
};

/* ── RPT-06 ──────────────────────────────────────────────────────────────── */

const pmCompliance: ReportDefinition = {
  code: "RPT-06",
  title: "Preventive Maintenance Compliance",
  description: "Scheduled versus completed PM occurrences over the last six months, with overdue exposure.",
  category: "Maintenance",
  icon: CalendarCheck,
  build: (data) => {
    const today = todayIso();
    const months = lastMonthKeys(6).map((key) => {
      const schedules = data.pmSchedules.filter((schedule) => schedule.scheduled_date.slice(0, 7) === key);
      const completed = schedules.filter((schedule) => schedule.status === "COMPLETED").length;
      const escalated = schedules.filter((schedule) => schedule.status === "ESCALATED_TO_BREAKDOWN").length;
      const overdue = schedules.filter(
        (schedule) => schedule.status === "SCHEDULED" && schedule.scheduled_date < today,
      ).length;
      return {
        key,
        label: monthLabel(key),
        scheduled: schedules.length,
        completed,
        escalated,
        overdue,
        compliance: percent(completed, schedules.length),
      };
    });

    const completed = data.pmSchedules.filter((schedule) => schedule.status === "COMPLETED").length;
    const overdueNow = data.pmSchedules.filter(
      (schedule) => schedule.status === "SCHEDULED" && schedule.scheduled_date < today,
    ).length;
    const escalated = data.pmSchedules.filter(
      (schedule) => schedule.status === "ESCALATED_TO_BREAKDOWN",
    ).length;

    return {
      kpis: [
        { label: "PM occurrences", value: data.pmSchedules.length, hint: "All scheduled visits", tone: "clinical" },
        { label: "Completed", value: completed, hint: `${percent(completed, data.pmSchedules.length)}% of all rows`, tone: "success" },
        {
          label: "Overdue now",
          value: overdueNow,
          hint: "Scheduled with a past date",
          tone: overdueNow > 0 ? "danger" : "success",
        },
        {
          label: "Escalated to Breakdown",
          value: escalated,
          hint: "Fault found during PM",
          tone: escalated > 0 ? "warning" : "neutral",
        },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: months.map((month) => ({
          name: month.label,
          Scheduled: month.scheduled,
          Completed: month.completed,
        })),
        series: [
          { key: "Scheduled", label: "Scheduled", color: COLORS.sky },
          { key: "Completed", label: "Completed", color: COLORS.emerald },
        ],
      },
      columns: [
        { key: "month", label: "Month", weight: 1.2 },
        { key: "scheduled", label: "Scheduled", align: "right" },
        { key: "completed", label: "Completed", align: "right" },
        { key: "escalated", label: "Escalated to Breakdown", align: "right" },
        { key: "overdue", label: "Overdue", align: "right" },
        { key: "compliance", label: "Compliance", align: "right" },
      ],
      rows: months.map((month) => ({
        month: month.label,
        scheduled: month.scheduled,
        completed: month.completed,
        escalated: month.escalated,
        overdue: month.overdue,
        compliance: `${month.compliance}%`,
      })),
      note: "Monthly compliance is the percentage of scheduled visits completed.",
    };
  },
};

/* ── RPT-07 ──────────────────────────────────────────────────────────────── */

const TICKET_PRIORITIES: TicketPriority[] = ["CRITICAL", "HIGH", "NORMAL"];

const breakdownReport: ReportDefinition = {
  code: "RPT-07",
  title: "Breakdown Volume & Downtime",
  description: "Corrective maintenance register with priority mix, status distribution and downtime hours.",
  category: "Maintenance",
  icon: Wrench,
  build: (data) => {
    const isOpen = (status: string) => status !== "RESOLVED" && status !== "CLOSED";
    const open = data.tickets.filter((ticket) => isOpen(ticket.status));
    const criticalOpen = open.filter((ticket) => ticket.priority === "CRITICAL").length;
    const closed = data.tickets.filter((ticket) => ticket.status === "CLOSED").length;
    const downtimeRows = data.tickets.filter((ticket) => ticket.downtime_hours !== null);
    const avgDowntime =
      downtimeRows.length === 0
        ? 0
        : downtimeRows.reduce((sum, ticket) => sum + (ticket.downtime_hours ?? 0), 0) /
          downtimeRows.length;

    return {
      kpis: [
        { label: "Service calls", value: data.tickets.length, hint: "All non-deleted tickets", tone: "clinical" },
        {
          label: "Open calls",
          value: open.length,
          hint: `${criticalOpen} critical`,
          tone: criticalOpen > 0 ? "danger" : "neutral",
        },
        { label: "Closed", value: closed, hint: "Resolution accepted", tone: "success" },
        {
          label: "Average downtime",
          value: `${avgDowntime.toFixed(1)} h`,
          hint: "Across tickets with downtime recorded",
          tone: "neutral",
        },
      ],
      chart: {
        kind: "stackedBar",
        xKey: "name",
        data: TICKET_PRIORITIES.map((priority) => {
          const tickets = data.tickets.filter((ticket) => ticket.priority === priority);
          return {
            name: TICKET_PRIORITY_LABELS[priority],
            Open: tickets.filter((ticket) => isOpen(ticket.status)).length,
            Resolved: tickets.filter((ticket) => ticket.status === "RESOLVED").length,
            Closed: tickets.filter((ticket) => ticket.status === "CLOSED").length,
          };
        }),
        series: [
          { key: "Open", label: "Open", color: COLORS.amber },
          { key: "Resolved", label: "Resolved", color: COLORS.sky },
          { key: "Closed", label: "Closed", color: COLORS.emerald },
        ],
      },
      columns: [
        { key: "ticket", label: "Ticket", weight: 1.1 },
        { key: "asset", label: "Asset", weight: 1.7 },
        { key: "department", label: "Department" },
        { key: "priority", label: "Priority" },
        { key: "status", label: "Status", weight: 1.1 },
        { key: "assigned", label: "Assigned to", weight: 1.1 },
        { key: "reported", label: "Reported", weight: 1 },
        { key: "downtime", label: "Downtime (h)", align: "right" },
      ],
      rows: data.tickets.map((ticket) => ({
        ticket: ticket.ticket_no,
        asset: assetLabel(data, ticket.asset_id),
        department: departmentName(data, ticket.department_id),
        priority: TICKET_PRIORITY_LABELS[ticket.priority],
        status: TICKET_STATUS_LABELS[ticket.status],
        assigned: ticket.assigned_to
          ? (data.maps.user.get(ticket.assigned_to)?.full_name ?? "Not set")
          : "Unassigned",
        reported: formatDate(ticket.reported_at),
        downtime: ticket.downtime_hours === null ? "Not set" : ticket.downtime_hours.toFixed(1),
      })),
      note: "Open = any status other than Resolved or Closed. Downtime is captured when a call is resolved.",
    };
  },
};

/* ── RPT-08 ──────────────────────────────────────────────────────────────── */

const calibrationReport: ReportDefinition = {
  code: "RPT-08",
  title: "Calibration Compliance",
  description: "Calibration certificate history with next-due ageing and agency traceability.",
  category: "Maintenance",
  icon: Gauge,
  build: (data) => {
    const states = countBy(data.calibrations, (record) => calibrationState(record.next_due_date));
    const overdue = states.get("Overdue") ?? 0;
    const dueSoon = states.get("Due Soon") ?? 0;
    const valid = states.get("Valid") ?? 0;

    return {
      kpis: [
        {
          label: "Certificates",
          value: data.calibrations.length,
          hint: "Calibration records",
          tone: "clinical",
        },
        {
          label: "Overdue",
          value: overdue,
          hint: "Next due date in the past",
          tone: overdue > 0 ? "danger" : "success",
        },
        {
          label: "Due in 30 days",
          value: dueSoon,
          hint: "Schedule the calibration lab",
          tone: dueSoon > 0 ? "warning" : "success",
        },
        { label: "Valid", value: valid, hint: "Beyond the 30-day window", tone: "success" },
      ],
      chart: {
        kind: "pie",
        xKey: "name",
        data: ["Overdue", "Due Soon", "Valid", "No due date"].map((state) => ({
          name: state,
          value: states.get(state) ?? 0,
        })),
        series: [{ key: "value", label: "Certificates", color: COLORS.clinical }],
      },
      columns: [
        { key: "asset", label: "Asset", weight: 1.8 },
        { key: "department", label: "Department" },
        { key: "certificate", label: "Certificate no", weight: 1.2 },
        { key: "calibrated", label: "Calibrated", weight: 1 },
        { key: "nextDue", label: "Next due", weight: 1 },
        { key: "days", label: "Days to due", align: "right" },
        { key: "state", label: "State" },
        { key: "agency", label: "Agency", weight: 1.2 },
      ],
      rows: data.calibrations.map((record) => {
        const asset = data.maps.asset.get(record.asset_id);
        const days = daysUntil(record.next_due_date);
        return {
          asset: assetLabel(data, record.asset_id),
          department: asset ? departmentName(data, asset.current_department_id) : "Not set",
          certificate: record.certificate_no ?? "Not set",
          calibrated: formatDate(record.calibrated_date),
          nextDue: record.next_due_date ? formatDate(record.next_due_date) : "Not set",
          days: days === null ? "Not set" : days,
          state: calibrationState(record.next_due_date),
          agency: record.agency_id
            ? (data.maps.vendor.get(record.agency_id)?.vendor_name ?? "Not set")
            : "Not set",
        };
      }),
      note: "The report recalculates due dates against today without changing the saved calibration status.",
    };
  },
};

/* ── RPT-09 ──────────────────────────────────────────────────────────────── */

const sparesReport: ReportDefinition = {
  code: "RPT-09",
  title: "Spares Stock & Reorder Exposure",
  description: "Stock on hand against reorder level, stock value and the most recent ledger movement per SKU.",
  category: "Inventory",
  icon: PackageSearch,
  build: (data) => {
    const lastMovement = new Map<string, string>();
    for (const txn of data.spareTransactions) {
      if (!lastMovement.has(txn.spare_id)) lastMovement.set(txn.spare_id, txn.transacted_at);
    }
    const low = data.spares.filter((spare) => spare.current_stock <= spare.reorder_level);
    const out = data.spares.filter((spare) => spare.current_stock === 0);
    const stockValue = data.spares.reduce(
      (sum, spare) => sum + spare.current_stock * (spare.unit_cost ?? 0),
      0,
    );

    const chartSpares = [...data.spares]
      .sort(
        (a, b) =>
          a.current_stock - a.reorder_level - (b.current_stock - b.reorder_level),
      )
      .slice(0, 8);

    return {
      kpis: [
        { label: "SKUs tracked", value: data.spares.length, hint: "Registered spare parts", tone: "clinical" },
        {
          label: "At / below reorder",
          value: low.length,
          hint: "Alerts the Biomedical Engineer",
          tone: low.length > 0 ? "warning" : "success",
        },
        {
          label: "Out of stock",
          value: out.length,
          hint: "Cannot be issued to a ticket",
          tone: out.length > 0 ? "warning" : "neutral",
        },
        { label: "Stock value", value: formatCurrency(stockValue), hint: "current stock × unit cost", tone: "success" },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: chartSpares.map((spare) => ({
          name: spare.spare_code,
          Stock: spare.current_stock,
          Reorder: spare.reorder_level,
        })),
        series: [
          { key: "Stock", label: "Stock", color: COLORS.clinical },
          { key: "Reorder", label: "Reorder level", color: COLORS.amber },
        ],
      },
      columns: [
        { key: "code", label: "Spare code", weight: 1.2 },
        { key: "name", label: "Spare name", weight: 1.7 },
        { key: "equipment", label: "Compatible equipment", weight: 1.5 },
        { key: "stock", label: "Stock", align: "right" },
        { key: "reorder", label: "Reorder", align: "right" },
        { key: "gap", label: "Gap", align: "right" },
        { key: "cost", label: "Unit cost", align: "right" },
        { key: "value", label: "Stock value", align: "right" },
        { key: "lastMove", label: "Last movement", weight: 1.1 },
      ],
      rows: data.spares.map((spare) => ({
        code: spare.spare_code,
        name: spare.spare_name,
        equipment: spare.compatible_catalog_id
          ? catalogName(data, spare.compatible_catalog_id)
          : "Not set",
        stock: spare.current_stock,
        reorder: spare.reorder_level,
        gap: spare.current_stock - spare.reorder_level,
        cost: formatCurrency(spare.unit_cost),
        value: formatCurrency(spare.current_stock * (spare.unit_cost ?? 0)),
        lastMove: lastMovement.has(spare.spare_id)
          ? formatDateTime(lastMovement.get(spare.spare_id)!)
          : "No movements",
      })),
      note: "The ledger updates stock automatically for each movement (Stock Receipt, Issued to Ticket or Stock Adjustment).",
    };
  },
};

/* ── RPT-10 ──────────────────────────────────────────────────────────────── */

const transfersReport: ReportDefinition = {
  code: "RPT-10",
  title: "Transfers & Condemnation",
  description: "Departmental movement and disposal register combining HOD transfers with condemnation records.",
  category: "Assets",
  icon: ArrowLeftRight,
  build: (data) => {
    const movement = new Map<string, { Incoming: number; Outgoing: number }>();
    for (const transfer of data.transfers) {
      const from = movement.get(transfer.from_department_id) ?? { Incoming: 0, Outgoing: 0 };
      from.Outgoing += 1;
      movement.set(transfer.from_department_id, from);
      const to = movement.get(transfer.to_department_id) ?? { Incoming: 0, Outgoing: 0 };
      to.Incoming += 1;
      movement.set(transfer.to_department_id, to);
    }

    const pending = data.transfers.filter(
      (transfer) =>
        transfer.transfer_status === "PENDING_HANDOVER" ||
        transfer.transfer_status === "PENDING_RECEIPT",
    ).length;
    const completed = data.transfers.filter(
      (transfer) => transfer.transfer_status === "COMPLETED",
    ).length;
    const disposed = data.decommissions.filter(
      (record) => record.status === "DISPOSED" || record.status === "CONDEMNED",
    ).length;

    const transferRows = data.transfers.map((transfer) => ({
      ref: `TR-${transfer.transfer_id.slice(0, 8)}`,
      type: "Transfer",
      asset: assetLabel(data, transfer.asset_id),
      route: `${departmentName(data, transfer.from_department_id)} → ${departmentName(
        data,
        transfer.to_department_id,
      )}`,
      status: TRANSFER_LABELS[transfer.transfer_status],
      start: formatDate(transfer.effective_from),
      end: transfer.effective_to ? formatDate(transfer.effective_to) : "Not set",
    }));

    const decommissionRows = data.decommissions.map((record) => ({
      ref: `DC-${record.decommission_id.slice(0, 8)}`,
      type: "Condemnation",
      asset: assetLabel(data, record.asset_id),
      route: record.reason,
      status: DECOMMISSION_LABELS[record.status],
      start: formatDate(record.created_at),
      end: record.disposal_date ? formatDate(record.disposal_date) : "Not set",
    }));

    return {
      kpis: [
        { label: "Transfers", value: data.transfers.length, hint: "HOD handover / receipt", tone: "clinical" },
        {
          label: "Pending",
          value: pending,
          hint: "Awaiting handover or receipt",
          tone: pending > 0 ? "warning" : "success",
        },
        { label: "Completed", value: completed, hint: "Asset custody moved", tone: "success" },
        {
          label: "Condemned / disposed",
          value: disposed,
          hint: `${formatCount(data.decommissions.length, "condemnation record")}`,
          tone: "neutral",
        },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: Array.from(movement.entries())
          .map(([departmentId, counts]) => ({
            name: departmentName(data, departmentId),
            Incoming: counts.Incoming,
            Outgoing: counts.Outgoing,
          }))
          .sort((a, b) => b.Incoming + b.Outgoing - (a.Incoming + a.Outgoing)),
        series: [
          { key: "Incoming", label: "Incoming", color: COLORS.emerald },
          { key: "Outgoing", label: "Outgoing", color: COLORS.amber },
        ],
      },
      columns: [
        { key: "ref", label: "Reference", weight: 1.1 },
        { key: "type", label: "Type" },
        { key: "asset", label: "Asset", weight: 1.7 },
        { key: "route", label: "Route / reason", weight: 2 },
        { key: "status", label: "Status", weight: 1.1 },
        { key: "start", label: "Effective / raised", weight: 1.1 },
        { key: "end", label: "Closed / disposed", weight: 1.1 },
      ],
      rows: [...transferRows, ...decommissionRows],
      pdfSections: [
        { title: "Transfers", rows: transferRows },
        { title: "Condemnation and disposal", rows: decommissionRows },
      ],
      note: "Permanent asset codes stay the same after a transfer.",
    };
  },
};

/* ── RPT-11 ──────────────────────────────────────────────────────────────── */

const utilizationReport: ReportDefinition = {
  code: "RPT-11",
  title: "Equipment Utilisation",
  description: "Shift-level operating hours and case/scan throughput by department. Aggregate counts only.",
  category: "Inventory",
  icon: Activity,
  build: (data) => {
    const totalHours = data.utilization.reduce((sum, log) => sum + (log.operating_hours ?? 0), 0);
    const totalCases = data.utilization.reduce((sum, log) => sum + (log.cases_or_scans_count ?? 0), 0);
    const hourLogs = data.utilization.filter(log => (log.operating_hours ?? 0) > 0).length;

    const byDepartment = new Map<string, { hours: number; cases: number }>();
    for (const log of data.utilization) {
      const entry = byDepartment.get(log.department_id) ?? { hours: 0, cases: 0 };
      entry.hours += log.operating_hours ?? 0;
      entry.cases += log.cases_or_scans_count ?? 0;
      byDepartment.set(log.department_id, entry);
    }

    return {
      kpis: [
        { label: "Shift logs", value: data.utilization.length, hint: "One row per asset/date/shift", tone: "clinical" },
        {
          label: "Operating hours",
          value: Number(totalHours.toFixed(2)),
          hint: "Sum of operating hours",
          tone: "neutral",
        },
        { label: "Cases / scans", value: totalCases, hint: "Total across shifts", tone: "neutral" },
        {
          label: "Average per shift",
          value: hourLogs ? `${Number((totalHours / hourLogs).toFixed(2))} h` : "Not set",
          hint: "Shifts with hours recorded",
          tone: "neutral",
        },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: Array.from(byDepartment.entries())
          .map(([departmentId, entry]) => ({
            name: departmentName(data, departmentId),
            "Operating hours": Number(entry.hours.toFixed(2)),
            "Cases / scans": entry.cases,
          }))
          .sort((a, b) => b["Operating hours"] - a["Operating hours"]),
        series: [
          { key: "Operating hours", label: "Operating hours", color: COLORS.clinical },
          { key: "Cases / scans", label: "Cases / scans", color: COLORS.violet },
        ],
      },
      columns: [
        { key: "date", label: "Date", weight: 1 },
        { key: "shift", label: "Shift" },
        { key: "asset", label: "Asset", weight: 1.8 },
        { key: "department", label: "Department", weight: 1.1 },
        { key: "hours", label: "Hours", align: "right" },
        { key: "cases", label: "Cases / scans", align: "right" },
        { key: "logged", label: "Logged by", weight: 1.2 },
      ],
      rows: data.utilization.map((log) => ({
        date: formatDate(log.log_date),
        shift: SHIFT_LABELS[log.shift_name],
        asset: assetLabel(data, log.asset_id),
        department: departmentName(data, log.department_id),
        hours: log.operating_hours || "Not set",
        cases: log.cases_or_scans_count || "Not set",
        logged: data.maps.user.get(log.logged_by)?.full_name ?? "Not set",
      })),
      note: "Daily utilisation logs store aggregate hours and counts only.",
    };
  },
};

/* ── RPT-12 ──────────────────────────────────────────────────────────────── */

const gatePassReport: ReportDefinition = {
  code: "RPT-12",
  title: "Gate Pass & External Movement",
  description: "Assets that left the hospital for repair, calibration or demo return, and whether they came back.",
  category: "Maintenance",
  icon: Receipt,
  build: (data) => {
    const today = todayIso();
    const outward = data.gatePasses.filter((pass) => pass.status === "OUTWARD");
    const returned = data.gatePasses.filter((pass) => pass.status === "RETURNED");
    const overdueReturns = outward.filter(
      (pass) => pass.expected_return_date !== null && pass.expected_return_date < today,
    ).length;

    const purposes = ["EXTERNAL_REPAIR", "CALIBRATION", "DEMO_RETURN"] as const;

    return {
      kpis: [
        { label: "Gate passes", value: data.gatePasses.length, hint: "All movements", tone: "clinical" },
        {
          label: "Outward",
          value: outward.length,
          hint: "Asset still outside",
          tone: outward.length > 0 ? "warning" : "success",
        },
        { label: "Returned", value: returned.length, hint: "Inward date recorded", tone: "success" },
        {
          label: "Overdue returns",
          value: overdueReturns,
          hint: "Expected return date passed",
          tone: overdueReturns > 0 ? "danger" : "success",
        },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: purposes.map((purpose) => ({
          name: GATE_PASS_PURPOSE_LABELS[purpose],
          Outward: data.gatePasses.filter(
            (pass) => pass.purpose === purpose && pass.status === "OUTWARD",
          ).length,
          Returned: data.gatePasses.filter(
            (pass) => pass.purpose === purpose && pass.status === "RETURNED",
          ).length,
        })),
        series: [
          { key: "Outward", label: "Outward", color: COLORS.amber },
          { key: "Returned", label: "Returned", color: COLORS.emerald },
        ],
      },
      columns: [
        { key: "pass", label: "Gate pass no", weight: 1.1 },
        { key: "asset", label: "Asset", weight: 1.8 },
        { key: "vendor", label: "Vendor / lab", weight: 1.3 },
        { key: "purpose", label: "Purpose", weight: 1.3 },
        { key: "outward", label: "Outward", weight: 1 },
        { key: "expected", label: "Expected return", weight: 1.1 },
        { key: "inward", label: "Inward", weight: 1 },
        { key: "status", label: "Status" },
        { key: "daysOut", label: "Days out", align: "right" },
      ],
      rows: data.gatePasses.map((pass) => {
        const end = pass.inward_date ? new Date(pass.inward_date).getTime() : Date.now();
        const start = new Date(pass.outward_date).getTime();
        return {
          pass: pass.gate_pass_no,
          asset: assetLabel(data, pass.asset_id),
          vendor: data.maps.vendor.get(pass.vendor_id)?.vendor_name ?? "Not set",
          purpose: GATE_PASS_PURPOSE_LABELS[pass.purpose],
          outward: formatDate(pass.outward_date),
          expected: pass.expected_return_date ? formatDate(pass.expected_return_date) : "Not set",
          inward: pass.inward_date ? formatDate(pass.inward_date) : "Not set",
          status: GATE_PASS_STATUS_LABELS[pass.status],
          daysOut: Math.max(0, Math.round((end - start) / 86_400_000)),
        };
      }),
      note: "Service calls determine the operational status of assets sent out for repairs.",
    };
  },
};

/* ── RPT-13 ──────────────────────────────────────────────────────────────── */

const AUDIT_ACTIONS = [
  "CREATE",
  "UPDATE",
  "STATUS_CHANGE",
  "APPROVE",
  "REJECT",
  "TRANSFER",
  "SOFT_DELETE",
] as const;

const auditReport: ReportDefinition = {
  code: "RPT-13",
  title: "Audit Trail & Data Governance",
  description: "Append-only audit activity by action and entity, plus verification and soft-delete hygiene.",
  category: "Governance",
  icon: ShieldCheck,
  build: (data) => {
    const actions = countBy(data.auditLogs, (log) => log.action_type);
    const entities = new Set(data.auditLogs.map((log) => log.entity_table));
    const softDeletes = data.auditLogs.filter((log) => log.action_type === "SOFT_DELETE").length;
    const unverified = data.assets.filter((asset) => !asset.is_verified).length;

    return {
      kpis: [
        {
          label: "Audit rows",
          value: data.auditLogs.length,
          hint: "Visible events in this report",
          tone: "clinical",
        },
        { label: "Entities tracked", value: entities.size, hint: "Distinct tables", tone: "neutral" },
        {
          label: "Soft deletes",
          value: softDeletes,
          hint: "No hard deletes exist",
          tone: "neutral",
        },
        {
          label: "Unverified assets",
          value: unverified,
          hint: "Registry hygiene",
          tone: unverified > 0 ? "warning" : "success",
        },
      ],
      chart: {
        kind: "bar",
        xKey: "name",
        data: AUDIT_ACTIONS.map((action) => ({
          name: labelOrHumanize(action),
          Events: actions.get(action) ?? 0,
        })),
        series: [{ key: "Events", label: "Events", color: COLORS.violet }],
      },
      columns: [
        { key: "when", label: "When", weight: 1.2 },
        { key: "actor", label: "Actor", weight: 1.2 },
        { key: "entity", label: "Entity", weight: 1.2 },
        { key: "action", label: "Action", weight: 1.1 },
        { key: "entityId", label: "Entity id", weight: 1.1 },
        { key: "changes", label: "Changed fields", align: "right" },
      ],
      rows: data.auditLogs.map((log) => ({
        when: formatDateTime(log.created_at),
        actor: log.actor_user_id
          ? (data.maps.user.get(log.actor_user_id)?.full_name ?? "Unknown user")
          : "System / SQL",
        entity: labelOrHumanize(log.entity_table),
        action: labelOrHumanize(log.action_type),
        entityId: log.entity_id.slice(0, 8),
        changes: changedFieldCount(log.old_values, log.new_values),
      })),
      note: "Audit events are recorded automatically. Authorized users can compare changes in Settings under Audit Logs.",
    };
  },
};

export const REPORT_DEFINITIONS: readonly ReportDefinition[] = [
  assetRegister,
  riskCoverage,
  indentPipeline,
  poSpend,
  warrantyCoverage,
  pmCompliance,
  breakdownReport,
  calibrationReport,
  sparesReport,
  transfersReport,
  utilizationReport,
  gatePassReport,
  auditReport,
];

export const REPORT_CATEGORIES: readonly ReportCategory[] = [
  "Assets",
  "Procurement",
  "Maintenance",
  "Inventory",
  "Governance",
];

export const REPORT_CATEGORY_TONES: Record<
  ReportCategory,
  "clinical" | "info" | "warning" | "success" | "neutral"
> = {
  Assets: "clinical",
  Procurement: "info",
  Maintenance: "warning",
  Inventory: "success",
  Governance: "neutral",
};

// Compute network KPIs and charts once. Build each hospital’s rows separately
// so even grouped reports and multi-section PDFs retain hospital attribution.
export function combinedReport(definition: ReportDefinition, data: ReportsData, hospitals: HospitalRow[]): ReportResult {
  // Distinguish identically named departments on the combined charts.
  const codes = new Map(hospitals.map(h => [h.hospital_id, h.code]));
  const department = new Map(data.departments.map(d => [
    d.department_id, { ...d, dept_name: (codes.get(d.hospital_id) ?? "Unknown") + " · " + d.dept_name },
  ]));
  const overall = definition.build({ ...data, maps: { ...data.maps, department } });
  const parts = hospitals.map(hospital => {
    const belongs = (row: { hospital_id: string }) => row.hospital_id === hospital.hospital_id;
    const result = definition.build({
      ...data, hospital,
      assets: data.assets.filter(belongs),
      catalogs: data.catalogs.filter(belongs),
      departments: data.departments.filter(belongs),
      locations: data.locations.filter(belongs),
      vendors: data.vendors.filter(belongs),
      users: data.users.filter(belongs),
      indents: data.indents.filter(belongs),
      purchaseOrders: data.purchaseOrders.filter(belongs),
      payments: data.payments.filter(belongs),
      pmSchedules: data.pmSchedules.filter(belongs),
      pmLogs: data.pmLogs.filter(belongs),
      tickets: data.tickets.filter(belongs),
      gatePasses: data.gatePasses.filter(belongs),
      calibrations: data.calibrations.filter(belongs),
      spares: data.spares.filter(belongs),
      spareTransactions: data.spareTransactions.filter(belongs),
      transfers: data.transfers.filter(belongs),
      decommissions: data.decommissions.filter(belongs),
      utilization: data.utilization.filter(belongs),
      auditLogs: data.auditLogs.filter(belongs),
    });
    const identify = (row: ReportResult["rows"][number]) => ({ hospital: hospital.code, ...row });
    return { rows: result.rows.map(identify), sections: result.pdfSections?.map(section => section.rows.map(identify)) };
  });
  return {
    ...overall,
    columns: [{ key: "hospital", label: "Hospital", weight: 1.2 }, ...overall.columns],
    rows: parts.flatMap(part => part.rows),
    pdfSections: overall.pdfSections?.map((section, i) => ({
      title: section.title, rows: parts.flatMap(part => part.sections?.[i] ?? []),
    })),
  };
}
