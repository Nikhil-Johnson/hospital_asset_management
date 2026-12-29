import type { AssetWithLocationRow, DashboardOverviewData } from "@/hooks/useDashboardOverview";
import {
  INDENT_LABELS,
  OPERATIONAL_LABELS,
  RISK_LABELS,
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
  OperationalStatus,
  PmScheduleRow,
  PurchaseOrderRow,
  RiskLevel,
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

export function toLocalDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseLocalDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDaysToDateKey(key: string, delta: number): string {
  const date = parseLocalDateKey(key);
  date.setDate(date.getDate() + delta);
  return toLocalDateKey(date);
}

function addDaysIso(days: number): string {
  return addDaysToDateKey(toLocalDateKey(new Date()), days);
}

export const metrics = { hours: "Operating hours", cases: "Cases / scans", logs: "Shift logs" };
export type Metric = keyof typeof metrics;
export type Period = 7 | 14 | "all";
const colors = ["#0F6258", "#3DA998", "#99DDD2", "#617889", "#829561", "#AAC0CD", "#526B46"];

export function buildUtilizationModel(
  data: DashboardOverviewData,
  period: Period,
  metric: Metric,
  today = toLocalDateKey(new Date()),
) {
  const logged = [...new Set(data.utilization.map(row => row.log_date))].sort();
  // 7-day and 14-day windows are anchored on today only. A window with no
  // shift logs stays empty instead of reaching back to older records.
  const dates = period === "all"
    ? logged
    : Array.from({ length: period }, (_, i) => addDaysToDateKey(today, i + 1 - period));

  const days = new Map(dates.map(date => [date, new Map<string, number>()]));
  const totals = { hours: 0, cases: 0, logs: 0 };
  const ids = new Set<string>();
  for (const row of data.utilization) {
    const day = days.get(row.log_date);
    if (!day) continue;
    const id = row.department_id;
    ids.add(id);
    const values = { hours: row.operating_hours ?? 0, cases: row.cases_or_scans_count ?? 0, logs: 1 };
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

/* ── Needs attention ──────────────────────────────────────────────────────── */

const ATTENTION_PRIORITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, NORMAL: 3 };
const ATTENTION_INK = {
  critical: "#A32F2B",
  high: "#B8610B",
  normal: "#57534E",
  approval: "#2C2E30",
} as const;

export type AttentionItem = {
  id: string;
  kind: "ticket" | "indent";
  title: string;
  meta: string;
  status: string;
  statusColor: string;
  rank: number;
  updatedAt: string;
  href: string;
};

function summarize(value: string | null | undefined, fallback: string, max = 58): string {
  const text = (value ?? "").trim();
  if (!text) return fallback;
  return text.length > max ? `${text.slice(0, max - 1)}...` : text;
}

export function buildAttentionModel(
  data: DashboardOverviewData,
  departmentNames: Map<string, string>,
): { items: AttentionItem[]; total: number } {
  const assetById = new Map(data.assets.map(asset => [asset.asset_id, asset]));
  const catalogNames = new Map(data.catalogs.map(catalog => [catalog.catalog_id, catalog.equipment_name]));
  const departmentName = (id: string | null) =>
    id ? (departmentNames.get(id) ?? "Unassigned") : "Unassigned";

  const tickets: AttentionItem[] = data.tickets
    .filter(ticket => ticket.status !== "RESOLVED" && ticket.status !== "CLOSED")
    .map(ticket => {
      const asset = assetById.get(ticket.asset_id);
      const equipment = asset?.catalog_id ? catalogNames.get(asset.catalog_id) : undefined;
      const code = asset?.permanent_asset_code ?? ticket.ticket_no;
      const priority = ticket.priority;
      const statusLabel = priority === "HIGH"
        ? `${TICKET_PRIORITY_LABELS.HIGH} priority`
        : TICKET_PRIORITY_LABELS[priority];
      const statusColor = priority === "CRITICAL"
        ? ATTENTION_INK.critical
        : priority === "HIGH"
          ? ATTENTION_INK.high
          : ATTENTION_INK.normal;
      return {
        id: ticket.ticket_id,
        kind: "ticket" as const,
        title: equipment ?? code ?? "Unlinked asset",
        meta: `${departmentName(ticket.department_id)} · ${code}`,
        status: statusLabel,
        statusColor,
        rank: ATTENTION_PRIORITY_RANK[priority] ?? 3,
        updatedAt: ticket.updated_at,
        href: `/tickets?ticket=${ticket.ticket_id}`,
      };
    });

  const indents: AttentionItem[] = data.indents
    .filter(indent => indent.status === "PENDING_HOD" || indent.status === "PENDING_PRINCIPAL")
    .map(indent => {
      const catalogName = indent.catalog_id ? catalogNames.get(indent.catalog_id) : undefined;
      return {
        id: indent.indent_id,
        kind: "indent" as const,
        title: catalogName ? `${catalogName} indent` : summarize(indent.justification, "Indent request"),
        meta: `${departmentName(indent.department_id)} · ${indent.indent_no}`,
        status: INDENT_LABELS[indent.status],
        statusColor: ATTENTION_INK.approval,
        rank: 2,
        updatedAt: indent.updated_at,
        href: "/procurement",
      };
    });

  const items = [...tickets, ...indents]
    .sort((a, b) => a.rank - b.rank || b.updatedAt.localeCompare(a.updatedAt));

  return { items, total: items.length };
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

/* ── Asset health ─────────────────────────────────────────────────────────── */

const OPERATIONAL_STATUS_ORDER: readonly OperationalStatus[] = [
  "ACTIVE",
  "UNDER_MAINTENANCE",
  "EXTERNAL_SERVICE",
  "CONDEMNED",
  "DISPOSED",
];

const RISK_ORDER: readonly RiskLevel[] = ["HIGH", "MEDIUM", "LOW"];

type ExpiryField = "warranty_end_date" | "amc_cmc_end_date" | "insurance_expiry_date";

export type AssetBreakdownRow = {
  key: string;
  label: string;
  active: number;
  total: number;
  percent: number;
  muted?: boolean;
};

export type AssetBreakdownSection = {
  title: "By department" | "By location";
  rows: AssetBreakdownRow[];
};

export type AssetExpirySummary = {
  expired: number;
  soon: number;
  dated: number;
};

export type AssetHealthModel = {
  total: number;
  active: number;
  inactive: number;
  verified: number;
  pendingVerification: number;
  breakdown: AssetBreakdownSection | null;
  statuses: Array<{
    key: OperationalStatus;
    label: string;
    count: number;
    tone: "neutral" | "warning" | "danger";
  }>;
  risks: Array<{ key: string; label: string; count: number }>;
  warranty: AssetExpirySummary;
  amc: AssetExpirySummary;
  insurance: AssetExpirySummary;
};

type AssetGroup = {
  key: string;
  label: string;
  total: number;
  active: number;
};

function groupAssets(
  assets: AssetWithLocationRow[],
  keyOf: (asset: AssetWithLocationRow) => string,
  labelOf: (asset: AssetWithLocationRow) => string,
): AssetGroup[] {
  const groups = new Map<string, AssetGroup>();
  for (const asset of assets) {
    const key = keyOf(asset);
    let group = groups.get(key);
    if (!group) {
      group = { key, label: labelOf(asset), total: 0, active: 0 };
      groups.set(key, group);
    }
    group.total += 1;
    if (asset.operational_status === "ACTIVE") group.active += 1;
  }
  return [...groups.values()].sort(
    (a, b) => b.total - a.total || a.label.localeCompare(b.label),
  );
}

function toBreakdownRows(groups: AssetGroup[], otherLabel: string): AssetBreakdownRow[] {
  const rows: AssetBreakdownRow[] = groups.slice(0, 6).map((group) => ({
    key: group.key,
    label: group.label,
    active: group.active,
    total: group.total,
    percent: group.total ? Math.round((group.active * 100) / group.total) : 0,
  }));
  if (groups.length > 6) {
    const rest = groups.slice(6);
    const active = rest.reduce((sum, group) => sum + group.active, 0);
    const total = rest.reduce((sum, group) => sum + group.total, 0);
    rows.push({
      key: "__other",
      label: otherLabel,
      active,
      total,
      percent: total ? Math.round((active * 100) / total) : 0,
      muted: true,
    });
  }
  return rows;
}

function countExpiries(
  assets: AssetWithLocationRow[],
  field: ExpiryField,
  today: string,
  soonLimit: string,
): AssetExpirySummary {
  let expired = 0;
  let soon = 0;
  let dated = 0;
  for (const asset of assets) {
    const value = asset[field];
    if (!value) continue;
    const dateKey = value.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    dated += 1;
    if (dateKey < today) expired += 1;
    else if (dateKey <= soonLimit) soon += 1;
  }
  return { expired, soon, dated };
}

function locationLabel(asset: AssetWithLocationRow): string {
  if (!asset.current_location_id || !asset.location) return "Unassigned";
  const parts = [
    asset.location.building_name,
    asset.location.room_ward_name ?? asset.location.floor,
  ].filter(Boolean);
  return parts.join(" · ") || "Unassigned";
}

export function buildAssetHealthModel(
  assets: AssetWithLocationRow[],
  departmentNames: Map<string, string>,
  today = toLocalDateKey(new Date()),
): AssetHealthModel {
  const total = assets.length;
  const active = assets.filter((asset) => asset.operational_status === "ACTIVE").length;
  const verified = assets.filter((asset) => asset.is_verified).length;

  const departmentGroups = groupAssets(
    assets,
    (asset) => asset.current_department_id ?? "__unassigned",
    (asset) =>
      asset.current_department_id
        ? departmentNames.get(asset.current_department_id) ?? "Unassigned"
        : "Unassigned",
  );
  const locationGroups = groupAssets(
    assets,
    (asset) => asset.current_location_id ?? "__unassigned",
    locationLabel,
  );

  let breakdown: AssetBreakdownSection | null = null;
  if (departmentGroups.length > 1) {
    breakdown = {
      title: "By department",
      rows: toBreakdownRows(departmentGroups, "Other departments"),
    };
  } else if (departmentGroups.length === 1 && locationGroups.length > 1) {
    breakdown = {
      title: "By location",
      rows: toBreakdownRows(locationGroups, "Other locations"),
    };
  }

  const statuses = OPERATIONAL_STATUS_ORDER.map((key) => {
    const count = assets.filter((asset) => asset.operational_status === key).length;
    const attention =
      count > 0 &&
      (key === "UNDER_MAINTENANCE" || key === "EXTERNAL_SERVICE" || key === "CONDEMNED" || key === "DISPOSED");
    const tone: "neutral" | "warning" | "danger" = !attention
      ? "neutral"
      : key === "UNDER_MAINTENANCE" || key === "EXTERNAL_SERVICE"
        ? "warning"
        : "danger";
    return { key, label: OPERATIONAL_LABELS[key], count, tone };
  });

  const risks: Array<{ key: string; label: string; count: number }> = RISK_ORDER.map((key) => ({
    key,
    label: RISK_LABELS[key],
    count: assets.filter((asset) => asset.risk_level === key).length,
  }));
  const unassignedRisk = assets.filter((asset) => !asset.risk_level).length;
  if (unassignedRisk > 0) {
    risks.push({ key: "UNASSIGNED", label: "Unassigned", count: unassignedRisk });
  }

  const soonLimit = addDaysToDateKey(today, 30);
  return {
    total,
    active,
    inactive: total - active,
    verified,
    pendingVerification: total - verified,
    breakdown,
    statuses,
    risks,
    warranty: countExpiries(assets, "warranty_end_date", today, soonLimit),
    amc: countExpiries(assets, "amc_cmc_end_date", today, soonLimit),
    insurance: countExpiries(assets, "insurance_expiry_date", today, soonLimit),
  };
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
      { label: "Awaiting review", value: String(pending), tone: pending > 0 ? "warning" : "neutral" },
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

export function buildSpareModel(spares: SpareRow[]) {
  const rows = spares.map(spare => ({
    id: spare.spare_id,
    name: spare.spare_name,
    stock: spare.current_stock,
    reorder: spare.reorder_level,
    low: spare.current_stock <= spare.reorder_level,
  }));
  rows.sort((a, b) => (a.stock - a.reorder) - (b.stock - b.reorder));
  const items = rows.slice(0, 6);
  return {
    items,
    scaleMax: Math.max(1, ...items.map(item => Math.max(item.stock, item.reorder))),
    skus: rows.length,
    units: rows.reduce((sum, item) => sum + item.stock, 0),
    // As in the inventory register, out-of-stock SKUs also count as low.
    low: rows.filter(item => item.low).length,
    out: rows.filter(item => item.stock === 0).length,
  };
}

const TRANSFER_ORDER = ["PENDING_HANDOVER", "PENDING_RECEIPT", "COMPLETED", "CANCELLED"] as const;

export function buildTransferModel(transfers: AssetTransferRow[], decommissions: DecommissioningRow[]) {
  return {
    stages: TRANSFER_ORDER.map(key => ({
      key,
      label: TRANSFER_LABELS[key],
      count: transfers.filter(transfer => transfer.transfer_status === key).length,
    })),
    pending: decommissions.filter(record => record.status === "PENDING_APPROVAL").length,
    condemned: decommissions.filter(record => record.status === "CONDEMNED").length,
    disposed: decommissions.filter(record => record.status === "DISPOSED").length,
  };
}
