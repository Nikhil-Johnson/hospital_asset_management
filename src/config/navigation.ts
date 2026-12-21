import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Boxes,
  CalendarCheck,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  PackageSearch,
  ShieldCheck,
  Stethoscope,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "@/types/bmamms";

export const NAV_KEYS = [
  "dashboard",
  "masters",
  "procurement",
  "assets",
  "transfers",
  "pm",
  "tickets",
  "calibration",
  "spares",
  "utilization",
  "reports",
  "settings",
] as const;

export type NavKey = (typeof NAV_KEYS)[number];

export type NavGroupId = "overview" | "assets" | "procurement" | "maintenance" | "inventory" | "governance";

export const NAV_GROUPS: ReadonlyArray<{ id: NavGroupId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "assets", label: "Assets" },
  { id: "procurement", label: "Procurement" },
  { id: "maintenance", label: "Maintenance" },
  { id: "inventory", label: "Inventory" },
  { id: "governance", label: "Governance" },
];

export type NavItem = {
  key: NavKey;
  path: string;
  label: string;
  group: NavGroupId;
  icon: LucideIcon;
  description: string;
};

/**
 * Top navigation sections. Each section is rendered as a dropdown (or a direct
 * link for Overview) and is hidden entirely when the signed-in role has no
 * permitted route inside it. Permission filtering still runs through
 * `canAccessNav`; this list only controls grouping and order.
 */
export type NavSection = {
  id: "overview" | "assets" | "maintenance" | "procurement" | "inventory" | "reports";
  label: string;
  keys: readonly NavKey[];
};

export const NAV_SECTIONS: readonly NavSection[] = [
  { id: "overview", label: "Overview", keys: ["dashboard"] },
  { id: "assets", label: "Assets", keys: ["assets", "masters", "transfers"] },
  { id: "maintenance", label: "Maintenance", keys: ["pm", "tickets", "calibration"] },
  { id: "procurement", label: "Procurement", keys: ["procurement"] },
  { id: "inventory", label: "Inventory", keys: ["spares", "utilization"] },
  { id: "reports", label: "Reports", keys: ["reports", "settings"] },
];

/**
 * Single source of truth for routes + navigation. All Phase-1 modules are live;
 * paths must not change.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    key: "dashboard",
    path: "/dashboard",
    label: "Dashboard",
    group: "overview",
    icon: LayoutDashboard,
    description: "Live Phase-1 KPIs scoped to your role and department.",
  },
  {
    key: "assets",
    path: "/assets",
    label: "Asset Registry",
    group: "assets",
    icon: Boxes,
    description: "Every biomedical asset with permanent code, QR label, risk level and custom attributes.",
  },
  {
    key: "masters",
    path: "/masters",
    label: "Master Catalog & Vendors",
    group: "assets",
    icon: Stethoscope,
    description: "Equipment catalogue, vendor/agency master and dynamic custom-field definitions.",
  },
  {
    key: "transfers",
    path: "/transfers",
    label: "Transfers & Condemnation",
    group: "assets",
    icon: ArrowLeftRight,
    description: "HOD handover/receipt transfers and the condemnation to disposal workflow.",
  },
  {
    key: "procurement",
    path: "/procurement",
    label: "Indents & Procurement",
    group: "procurement",
    icon: ClipboardList,
    description: "Indent approval chain, purchase orders and milestone payments.",
  },
  {
    key: "pm",
    path: "/pm",
    label: "Preventive Maintenance",
    group: "maintenance",
    icon: CalendarCheck,
    description: "Trigger-generated PM schedules, checklists and PM logs.",
  },
  {
    key: "tickets",
    path: "/tickets",
    label: "Breakdown Service Calls",
    group: "maintenance",
    icon: Wrench,
    description: "Corrective maintenance tickets, assignment, downtime and vendor follow-up.",
  },
  {
    key: "calibration",
    path: "/calibration",
    label: "Calibration",
    group: "maintenance",
    icon: Gauge,
    description: "Calibration certificates, next-due tracking and overdue escalation.",
  },
  {
    key: "spares",
    path: "/spares",
    label: "Spares Inventory",
    group: "inventory",
    icon: PackageSearch,
    description: "Stock ledger, reorder alerts and issuing spares against a ticket.",
  },
  {
    key: "utilization",
    path: "/utilization",
    label: "Daily Utilization Logs",
    group: "inventory",
    icon: Activity,
    description: "Shift-wise operating hours and case/scan counts, never patient data.",
  },
  {
    key: "reports",
    path: "/reports",
    label: "Reports",
    group: "governance",
    icon: BarChart3,
    description: "Thirteen cross-module reports with CSV, Excel and PDF export.",
  },
  {
    key: "settings",
    path: "/settings",
    label: "System Settings & Audit Logs",
    group: "governance",
    icon: ShieldCheck,
    description: "Hospital structure, custom fields, users/roles and the append-only audit trail.",
  },
];

/** Role → modules the UI allows. RLS stays hospital-wide in Phase 1. */
export const ROLE_MATRIX: Record<UserRole, readonly NavKey[]> = {
  SUPER_ADMIN: NAV_KEYS,
  HOSPITAL_ADMIN: NAV_KEYS,
  BME_ENGINEER: [
    "dashboard",
    "masters",
    "procurement",
    "assets",
    "transfers",
    "pm",
    "tickets",
    "calibration",
    "spares",
    "utilization",
    "reports",
  ],
  BME_STAFF: [
    "dashboard",
    "assets",
    "transfers",
    "pm",
    "tickets",
    "calibration",
    "spares",
    "utilization",
  ],
  DEPT_HOD: [
    "dashboard",
    "procurement",
    "assets",
    "transfers",
    "pm",
    "tickets",
    "utilization",
    "reports",
  ],
  DEPT_USER: ["dashboard", "procurement", "assets", "tickets", "utilization"],
  TECHNICIAN: ["dashboard", "assets", "pm", "tickets", "calibration", "spares", "utilization"],
  PURCHASE_DEPT: ["dashboard", "masters", "procurement", "assets", "spares", "reports"],
  ACCOUNTS_ADMIN: ["dashboard", "procurement", "assets", "reports"],
};

export const CREATE_SERVICE_CALL_ROLES: readonly UserRole[] = [
  "SUPER_ADMIN",
  "HOSPITAL_ADMIN",
  "BME_ENGINEER",
  "BME_STAFF",
  "DEPT_HOD",
  "DEPT_USER",
];

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  HOSPITAL_ADMIN: "Hospital Admin",
  BME_ENGINEER: "BME Engineer",
  BME_STAFF: "BME Staff",
  DEPT_HOD: "Dept HOD",
  DEPT_USER: "Dept User",
  TECHNICIAN: "Technician",
  PURCHASE_DEPT: "Purchase Dept",
  ACCOUNTS_ADMIN: "Accounts Admin",
};

export function canAccessNav(role: UserRole | null, key: NavKey): boolean {
  if (!role) return false;
  return ROLE_MATRIX[role].includes(key);
}

export function navItemsForRole(role: UserRole | null): NavItem[] {
  if (!role) return [];
  return NAV_ITEMS.filter((item) => ROLE_MATRIX[role].includes(item.key));
}

export function navItemByPath(path: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.path === path);
}
