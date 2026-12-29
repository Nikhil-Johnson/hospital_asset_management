import { ROLE_LABELS } from "@/lib/display";
import type { UserRole } from "@/types/bmamms";

export type DemoAccount = {
  email: string;
  fullName: string;
  role: UserRole;
  roleLabel: string;
  deptCode: string;
  deptName: string;
  summary: string;
};

/**
 * The 9 seeded public.users accounts (AGENTS.md §7). Mirrored here so the
 * login panel works before any session exists — anon cannot read public.users
 * because every RLS policy is TO authenticated.
 *
 * These identities are provisioned with a shared password by
 * supabase/migrations/003_auth_rls_bridge.sql.
 */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: "super.admin@gmch.example.org",
    fullName: "Arjun Menon",
    role: "SUPER_ADMIN",
    roleLabel: ROLE_LABELS.SUPER_ADMIN,
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Full access, including settings and audit logs",
  },
  {
    email: "hospital.admin@gmch.example.org",
    fullName: "Dr. Priya Nair",
    role: "HOSPITAL_ADMIN",
    roleLabel: ROLE_LABELS.HOSPITAL_ADMIN,
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Hospital-wide operations and approvals",
  },
  {
    email: "bme.engineer@gmch.example.org",
    fullName: "Rahul Krishnan",
    role: "BME_ENGINEER",
    roleLabel: ROLE_LABELS.BME_ENGINEER,
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Maintenance, calibration, spares and alerts",
  },
  {
    email: "bme.staff@gmch.example.org",
    fullName: "Sneha Thomas",
    role: "BME_STAFF",
    roleLabel: ROLE_LABELS.BME_STAFF,
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Execute PM schedules and service calls",
  },
  {
    email: "car.hod@gmch.example.org",
    fullName: "Dr. Anil Varma",
    role: "DEPT_HOD",
    roleLabel: ROLE_LABELS.DEPT_HOD,
    deptCode: "CAR",
    deptName: "Cardiology",
    summary: "Department dashboard and indent review",
  },
  {
    email: "car.user@gmch.example.org",
    fullName: "Meera Joseph",
    role: "DEPT_USER",
    roleLabel: ROLE_LABELS.DEPT_USER,
    deptCode: "CAR",
    deptName: "Cardiology",
    summary: "Raise indents and report breakdowns",
  },
  {
    email: "biomed.tech@gmch.example.org",
    fullName: "Vinod Kumar",
    role: "TECHNICIAN",
    roleLabel: ROLE_LABELS.TECHNICIAN,
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Hospital-wide service calls, maintenance and utilization",
  },
  {
    email: "purchase.officer@gmch.example.org",
    fullName: "Latha Pillai",
    role: "PURCHASE_DEPT",
    roleLabel: ROLE_LABELS.PURCHASE_DEPT,
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Indents, purchase orders and vendors",
  },
  {
    email: "accounts.officer@gmch.example.org",
    fullName: "Suresh Babu",
    role: "ACCOUNTS_ADMIN",
    roleLabel: ROLE_LABELS.ACCOUNTS_ADMIN,
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Payments, procurement finance and reports",
  },
];

export function findDemoAccount(email: string): DemoAccount | undefined {
  return demoAccounts(email.endsWith("@gmch2.example.org") ? "GMCH-02" : "GMCH-01").find((account) => account.email === email);
}

const secondNames: Partial<Record<UserRole, string>> = {
  HOSPITAL_ADMIN: "Dr. Devika Nambiar", BME_ENGINEER: "Faisal Basheer", BME_STAFF: "Anjana Das",
  DEPT_HOD: "Dr. Leena Joseph", DEPT_USER: "Rishi Varghese", TECHNICIAN: "Sajith P K",
  PURCHASE_DEPT: "Asha Mathew", ACCOUNTS_ADMIN: "Vivek Raj",
};

export function demoAccounts(code: string) {
  return DEMO_ACCOUNTS.map(account => account.role === "SUPER_ADMIN"
    ? { ...account, deptCode: "All hospitals" }
    : code === "GMCH-02" ? { ...account, email: account.email.replace("@gmch.", "@gmch2."), fullName: secondNames[account.role]! } : account);
}
