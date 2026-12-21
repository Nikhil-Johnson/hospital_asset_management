import type { DashboardOverviewData } from "@/hooks/useDashboardOverview";
import {
  DECOMMISSION_LABELS,
  INDENT_LABELS,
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

export const metrics = { hours: "Operating hours", cases: "Cases / scans", logs: "Shift logs" };
export type Metric = keyof typeof metrics;
export type Period = 7 | 14 | "all";
const colors = ["#0F6258", "#3DA998", "#99DDD2", "#617889", "#829561", "#AAC0CD", "#526B46"];

export function buildUtilizationModel(data: DashboardOverviewData, period: Period, metric: Metric) {
  const today = todayIso();
  const logged = [...new Set(data.utilization.map(row => row.log_date))].sort();
  let dates = logged;
  if (period !== "all") {
    dates = Array.from({ length: period }, (_, i) => addDaysIso(i + 1 - period));
    if (period === 7 && !logged.some(date => dates.includes(date))) {
      dates = logged.filter(date => date <= today).slice(-7);
    }
  }

  const days = new Map(dates.map(date => [date, new Map<string, number>()]));
  const totals = { hours: 0, cases: 0, logs: 0 };
  const ids = new Set<string>();
  for (const row of data.utilization) {
    const day = days.get(row.log_date);
    if (!day) continue;
    const id = row.department_id;
    ids.add(id);
    const values = { hours: row.operating_hours ?? 0, cases: row.cases_or_scans_count, logs: 1 };
    totals.hours += values.hours;
    totals.cases += values.cases;
    totals.logs++;
    day.set(id, (day.get(id) ?? 0) + values[metric]);
  }

  const names = new Map(data.departments.map(d => [d.department_id, d.dept_name]));
  const departments = [...ids].map(id => ({ id, name: names.get(id) ?? "Unassigned" }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d, i) => ({ ...d, color: colors[i % colors.length] }));
  const daily = [...days].map(([date, day]) => {
    const values = departments.map(d => day.get(d.id) ?? 0);
    const top = values.reduce((last, value, i) => value > 0 ? i : last, -1);
    return { date, values, top, total: values.reduce((a, b) => a + b, 0) };
  });
  return { today, daily, departments, totals };
}

function groupBy<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
}

export function buildAssetModel(assets: AssetRow[], names: Map<string, string>) {
  const active = (a: AssetRow) => a.operational_status === "ACTIVE";
  const department = (a: AssetRow) => a.current_department_id ?? "";
  const filters = [
    { label: "Active", matches: active, color: "#0F6258" },
    { label: "Inactive", matches: (a: AssetRow) => !active(a), color: "#DCE3E6" },
    { label: "High risk", matches: (a: AssetRow) => a.risk_level === "HIGH" },
    { label: "Verified", matches: (a: AssetRow) => a.is_verified },
  ];
  const items = filters.map(filter => {
    const rows = assets.filter(filter.matches);
    const departments = groupBy(rows, department).map(([id, units]) => ({
      id, name: names.get(id) ?? "Unassigned", count: units.length,
      codes: units.length <= 3 ? units.map(a => a.permanent_asset_code) : undefined,
    }));
    return { ...filter, count: rows.length, departments };
  });

  // Cap the number of gaps even when there are many small departments.
  const ordered = [...assets].sort((a, b) => Number(active(b)) - Number(active(a))
    || department(a).localeCompare(department(b)) || a.permanent_asset_code.localeCompare(b.permanent_asset_code));
  const groups = groupBy(ordered, a => assets.length <= 24 ? a.asset_id : active(a) + department(a));
  const slices = groups.length > 24 ? groupBy(ordered, a => String(active(a))) : groups;
  let start = 0;
  const segments = slices.map(([key, rows]) => {
    const size = rows.length / assets.length * 100;
    const status = active(rows[0]) ? 0 : 1;
    const fractions = filters.map(filter => rows.filter(filter.matches).length / rows.length);
    const segment = { key, start, size, status, fractions };
    start += size;
    return segment;
  });
  return { items, segments };
}

export function buildPmModel(data: DashboardOverviewData) {
  const today = todayIso();
  const soon = addDaysIso(7);
  const names = new Map(data.departments.map(d => [d.department_id, d.dept_name]));
  const department = new Map(data.assets.map(a => [a.asset_id, a.current_department_id]));
  const buckets: PmScheduleRow[][] = [[], [], [], []];
  let escalated = 0;
  for (const row of data.pmSchedules) {
    if (row.status === "ESCALATED_TO_BREAKDOWN") escalated++;
    else if (row.status === "COMPLETED") buckets[3].push(row);
    else if (row.status === "OVERDUE" || row.scheduled_date < today) buckets[0].push(row);
    else if (row.scheduled_date <= soon) buckets[1].push(row);
    else buckets[2].push(row);
  }
  const items = [
    { label: "Overdue", color: "#B91C1C", ink: "#B91C1C" },
    { label: "Due in 7 days", color: "#C2822A", ink: "#A16207" },
    { label: "Upcoming", color: "#3B827B" },
    { label: "Completed", color: "#8BC6BB" },
  ].map((item, i) => ({
    ...item, count: buckets[i].length,
    departments: groupBy(buckets[i], row => department.get(row.asset_id) ?? "")
      .map(([id, rows]) => ({ id, name: names.get(id) ?? "Unassigned", count: rows.length })),
  }));
  return { items, escalated };
}

export function buildCalibrationModel(records: CalibrationRow[]) {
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

  return { overdue, dueSoon, scheduled };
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
