import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import {
  DECOMMISSION_LABELS,
  INDENT_LABELS,
  OPERATIONAL_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  TRANSFER_LABELS,
} from "@/lib/display";
import { todayIso } from "@/lib/format";
import type {
  AssetRow,
  BreakdownTicketRow,
  CalibrationRow,
  DecommissioningRow,
  IndentRow,
  PmScheduleRow,
  PurchaseOrderRow,
  SpareRow,
  AssetTransferRow,
} from "@/types/bmamms";

/**
 * Editorial chart palette. Forest teal carries the primary series, stone the
 * secondary ones, and ochre / brick are reserved for due-soon and overdue or
 * critical counts. Rules and axes stay hairline and muted.
 */
export const CHART_COLORS = {
  primary: "#115E59",
  accent: "#3F7A73",
  slate: "#78716C",
  steel: "#D6D3D1",
  amber: "#B45309",
  crimson: "#B91C1C",
};

export const CHART_RULE = "#E5E5E0";

export type ProgressItem = {
  key: string;
  label: string;
  count: number;
  color: string;
};

export type MiniStat = {
  label: string;
  value: string;
  tone?: "neutral" | "primary" | "accent" | "warning" | "danger";
};

function addDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function shortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/* ── Utilization ──────────────────────────────────────────────────────────── */

export type UtilizationModel = {
  daily: Array<{ day: string; hours: number; cases: number }>;
  stats: MiniStat[];
};

export function buildUtilizationModel(data: DashboardOverviewData): UtilizationModel {
  const byDay = new Map<string, { hours: number; cases: number }>();
  let totalHours = 0;
  let totalCases = 0;
  const departmentIds = new Set<string>();

  for (const log of data.utilization) {
    const hours = log.operating_hours ?? 0;
    totalHours += hours;
    totalCases += log.cases_or_scans_count;
    departmentIds.add(log.department_id);

    const entry = byDay.get(log.log_date) ?? { hours: 0, cases: 0 };
    entry.hours += hours;
    entry.cases += log.cases_or_scans_count;
    byDay.set(log.log_date, entry);
  }

  const daily = [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-10)
    .map(([logDate, value]) => ({
      day: shortDate(logDate),
      hours: round1(value.hours),
      cases: value.cases,
    }));

  return {
    daily,
    stats: [
      { label: "Operating hours", value: String(round1(totalHours)), tone: "primary" },
      { label: "Cases / scans", value: String(totalCases), tone: "neutral" },
      { label: "Shift logs", value: String(data.utilization.length), tone: "neutral" },
      { label: "Departments covered", value: String(departmentIds.size), tone: "neutral" },
    ],
  };
}

/* ── Asset registry ───────────────────────────────────────────────────────── */

export type AssetModel = {
  byDepartment: Array<{ name: string; count: number }>;
  statuses: Array<{ key: string; label: string; count: number; color: string }>;
  stats: MiniStat[];
};

const OPERATIONAL_ORDER = [
  "ACTIVE",
  "UNDER_MAINTENANCE",
  "EXTERNAL_SERVICE",
  "CONDEMNED",
  "DISPOSED",
] as const;

const OPERATIONAL_COLORS: Record<string, string> = {
  ACTIVE: CHART_COLORS.primary,
  UNDER_MAINTENANCE: CHART_COLORS.amber,
  EXTERNAL_SERVICE: CHART_COLORS.accent,
  CONDEMNED: CHART_COLORS.crimson,
  DISPOSED: CHART_COLORS.slate,
};

export function buildAssetModel(assets: AssetRow[], departmentNames: Map<string, string>): AssetModel {
  const byDepartment = new Map<string, number>();
  for (const asset of assets) {
    const name = asset.current_department_id
      ? (departmentNames.get(asset.current_department_id) ?? "Unassigned")
      : "Unassigned";
    byDepartment.set(name, (byDepartment.get(name) ?? 0) + 1);
  }

  const statuses = OPERATIONAL_ORDER.map((key) => ({
    key,
    label: OPERATIONAL_LABELS[key],
    count: assets.filter((asset) => asset.operational_status === key).length,
    color: OPERATIONAL_COLORS[key] ?? CHART_COLORS.slate,
  }));

  const verified = assets.filter((asset) => asset.is_verified).length;
  const highRisk = assets.filter((asset) => asset.risk_level === "HIGH").length;

  return {
    byDepartment: [...byDepartment.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    statuses,
    stats: [
      { label: "Assets", value: String(assets.length), tone: "primary" },
      { label: "Active", value: String(statuses[0]?.count ?? 0), tone: "accent" },
      { label: "High risk", value: String(highRisk), tone: highRisk > 0 ? "warning" : "neutral" },
      { label: "Verified", value: String(verified), tone: "neutral" },
    ],
  };
}

/* ── Preventive maintenance ───────────────────────────────────────────────── */

export type PmModel = {
  items: ProgressItem[];
  stats: MiniStat[];
};

export function buildPmModel(schedules: PmScheduleRow[]): PmModel {
  const today = todayIso();
  const soon = addDaysIso(7);
  let completed = 0;
  let dueSoon = 0;
  let upcoming = 0;
  let overdue = 0;
  let escalated = 0;

  for (const schedule of schedules) {
    if (schedule.status === "COMPLETED") {
      completed += 1;
    } else if (schedule.status === "ESCALATED_TO_BREAKDOWN") {
      escalated += 1;
    } else if (schedule.status === "OVERDUE" || schedule.scheduled_date < today) {
      overdue += 1;
    } else if (schedule.scheduled_date <= soon) {
      dueSoon += 1;
    } else {
      upcoming += 1;
    }
  }

  const open = dueSoon + upcoming + overdue;

  return {
    items: [
      { key: "completed", label: "Completed", count: completed, color: CHART_COLORS.primary },
      { key: "due", label: "Due in 7 days", count: dueSoon, color: CHART_COLORS.amber },
      { key: "upcoming", label: "Upcoming", count: upcoming, color: CHART_COLORS.accent },
      { key: "overdue", label: "Overdue", count: overdue, color: CHART_COLORS.crimson },
      { key: "escalated", label: "Escalated to breakdown", count: escalated, color: CHART_COLORS.steel },
    ],
    stats: [
      { label: "Open schedules", value: String(open), tone: "primary" },
      { label: "Due this week", value: String(dueSoon), tone: dueSoon > 0 ? "warning" : "neutral" },
      { label: "Overdue", value: String(overdue), tone: overdue > 0 ? "danger" : "neutral" },
      { label: "Completed", value: String(completed), tone: "accent" },
    ],
  };
}

/* ── Calibration ──────────────────────────────────────────────────────────── */

export type CalibrationModel = {
  items: ProgressItem[];
  stats: MiniStat[];
};

export function buildCalibrationModel(records: CalibrationRow[]): CalibrationModel {
  const today = todayIso();
  const soon = addDaysIso(30);
  let overdue = 0;
  let dueSoon = 0;
  let scheduled = 0;

  for (const record of records) {
    if (!record.next_due_date) {
      scheduled += 1;
    } else if (record.next_due_date < today) {
      overdue += 1;
    } else if (record.next_due_date <= soon) {
      dueSoon += 1;
    } else {
      scheduled += 1;
    }
  }

  return {
    items: [
      { key: "valid", label: "Scheduled beyond 30 days", count: scheduled, color: CHART_COLORS.primary },
      { key: "due", label: "Due within 30 days", count: dueSoon, color: CHART_COLORS.amber },
      { key: "overdue", label: "Overdue", count: overdue, color: CHART_COLORS.crimson },
    ],
    stats: [
      { label: "Certificates", value: String(records.length), tone: "primary" },
      { label: "Due soon", value: String(dueSoon), tone: dueSoon > 0 ? "warning" : "neutral" },
      { label: "Overdue", value: String(overdue), tone: overdue > 0 ? "danger" : "neutral" },
    ],
  };
}

/* ── Breakdown service calls ──────────────────────────────────────────────── */

export type TicketModel = {
  priority: Array<{ label: string; count: number }>;
  statuses: ProgressItem[];
  stats: MiniStat[];
  openTotal: number;
};

const OPEN_TICKET_STATUSES = ["OPEN", "ASSIGNED", "IN_PROGRESS", "EXTERNAL_SERVICE"] as const;

export function buildTicketModel(tickets: BreakdownTicketRow[]): TicketModel {
  const open = tickets.filter(
    (ticket) => ticket.status !== "RESOLVED" && ticket.status !== "CLOSED",
  );
  const closed = tickets.length - open.length;

  const priority = (["CRITICAL", "HIGH", "NORMAL"] as const).map((key) => ({
    label: TICKET_PRIORITY_LABELS[key],
    count: open.filter((ticket) => ticket.priority === key).length,
  }));

  const statuses = OPEN_TICKET_STATUSES.map((key) => ({
    key,
    label: TICKET_STATUS_LABELS[key],
    count: open.filter((ticket) => ticket.status === key).length,
    color:
      key === "OPEN"
        ? CHART_COLORS.amber
        : key === "ASSIGNED"
          ? CHART_COLORS.accent
          : key === "IN_PROGRESS"
            ? CHART_COLORS.primary
            : CHART_COLORS.steel,
  }));

  const unassigned = open.filter((ticket) => !ticket.assigned_to).length;

  return {
    priority,
    statuses,
    openTotal: open.length,
    stats: [
      { label: "Open calls", value: String(open.length), tone: "primary" },
      {
        label: "Critical",
        value: String(priority[0]?.count ?? 0),
        tone: (priority[0]?.count ?? 0) > 0 ? "danger" : "neutral",
      },
      { label: "Unassigned", value: String(unassigned), tone: unassigned > 0 ? "warning" : "neutral" },
      { label: "Resolved / closed", value: String(closed), tone: "accent" },
    ],
  };
}

/* ── Indents & procurement ────────────────────────────────────────────────── */

export type ProcurementModel = {
  items: ProgressItem[];
  stats: MiniStat[];
  totalPoValue: number;
};

const INDENT_ORDER = [
  "PENDING_HOD",
  "PENDING_PRINCIPAL",
  "APPROVED_FOR_PURCHASE",
  "PO_UPLOADED",
  "FULFILLED",
  "REJECTED",
] as const;

const INDENT_COLORS: Record<string, string> = {
  PENDING_HOD: CHART_COLORS.amber,
  PENDING_PRINCIPAL: CHART_COLORS.accent,
  APPROVED_FOR_PURCHASE: CHART_COLORS.primary,
  PO_UPLOADED: CHART_COLORS.steel,
  FULFILLED: CHART_COLORS.slate,
  REJECTED: CHART_COLORS.crimson,
};

export function buildProcurementModel(
  indents: IndentRow[],
  purchaseOrders: PurchaseOrderRow[],
): ProcurementModel {
  const items = INDENT_ORDER.map((key) => ({
    key,
    label: INDENT_LABELS[key],
    count: indents.filter((indent) => indent.status === key).length,
    color: INDENT_COLORS[key] ?? CHART_COLORS.slate,
  }));

  const pending = indents.filter(
    (indent) => indent.status === "PENDING_HOD" || indent.status === "PENDING_PRINCIPAL",
  ).length;

  return {
    items,
    stats: [
      { label: "Indents", value: String(indents.length), tone: "primary" },
      { label: "Awaiting approval", value: String(pending), tone: pending > 0 ? "warning" : "neutral" },
      { label: "Purchase orders", value: String(purchaseOrders.length), tone: "neutral" },
      {
        label: "PO value",
        value: String(purchaseOrders.reduce((sum, po) => sum + (po.total_amount ?? 0), 0)),
        tone: "neutral",
      },
    ],
    totalPoValue: purchaseOrders.reduce((sum, po) => sum + (po.total_amount ?? 0), 0),
  };
}

/* ── Spares ───────────────────────────────────────────────────────────────── */

export type SpareModel = {
  items: Array<{ name: string; stock: number; reorder: number; low: boolean }>;
  stats: MiniStat[];
};

export function buildSpareModel(spares: SpareRow[]): SpareModel {
  const lowestFirst = [...spares].sort(
    (a, b) => a.current_stock - a.reorder_level - (b.current_stock - b.reorder_level),
  );
  const low = spares.filter((spare) => spare.current_stock <= spare.reorder_level).length;
  const out = spares.filter((spare) => spare.current_stock === 0).length;
  const units = spares.reduce((sum, spare) => sum + spare.current_stock, 0);

  return {
    items: lowestFirst.slice(0, 6).map((spare) => ({
      name: spare.spare_name.length > 18 ? `${spare.spare_name.slice(0, 17)}...` : spare.spare_name,
      stock: spare.current_stock,
      reorder: spare.reorder_level,
      low: spare.current_stock <= spare.reorder_level,
    })),
    stats: [
      { label: "SKUs", value: String(spares.length), tone: "primary" },
      { label: "Low stock", value: String(low), tone: low > 0 ? "warning" : "neutral" },
      { label: "Out of stock", value: String(out), tone: out > 0 ? "danger" : "neutral" },
      { label: "Units on hand", value: String(units), tone: "neutral" },
    ],
  };
}

/* ── Transfers & condemnation ─────────────────────────────────────────────── */

export type TransferModel = {
  transferItems: ProgressItem[];
  decommissionItems: ProgressItem[];
  stats: MiniStat[];
};

const TRANSFER_ORDER = ["PENDING_HANDOVER", "PENDING_RECEIPT", "COMPLETED", "CANCELLED"] as const;
const DECOMMISSION_ORDER = ["PENDING_APPROVAL", "CONDEMNED", "DISPOSED"] as const;

export function buildTransferModel(
  transfers: AssetTransferRow[],
  decommissions: DecommissioningRow[],
): TransferModel {
  const transferItems = TRANSFER_ORDER.map((key) => ({
    key,
    label: TRANSFER_LABELS[key],
    count: transfers.filter((transfer) => transfer.transfer_status === key).length,
    color:
      key === "PENDING_HANDOVER"
        ? CHART_COLORS.amber
        : key === "PENDING_RECEIPT"
          ? CHART_COLORS.accent
          : key === "COMPLETED"
            ? CHART_COLORS.primary
            : CHART_COLORS.slate,
  }));

  const decommissionItems = DECOMMISSION_ORDER.map((key) => ({
    key,
    label: DECOMMISSION_LABELS[key],
    count: decommissions.filter((record) => record.status === key).length,
    color:
      key === "PENDING_APPROVAL"
        ? CHART_COLORS.amber
        : key === "CONDEMNED"
          ? CHART_COLORS.crimson
          : CHART_COLORS.slate,
  }));

  const pendingHandover = transferItems[0]?.count ?? 0;
  const pendingReceipt = transferItems[1]?.count ?? 0;
  const pendingApproval = decommissionItems[0]?.count ?? 0;
  const disposed = decommissionItems[2]?.count ?? 0;

  return {
    transferItems,
    decommissionItems,
    stats: [
      { label: "Pending handover", value: String(pendingHandover), tone: pendingHandover > 0 ? "warning" : "neutral" },
      { label: "Pending receipt", value: String(pendingReceipt), tone: pendingReceipt > 0 ? "warning" : "neutral" },
      { label: "Condemnation queue", value: String(pendingApproval), tone: pendingApproval > 0 ? "warning" : "neutral" },
      { label: "Disposed", value: String(disposed), tone: "neutral" },
    ],
  };
}
