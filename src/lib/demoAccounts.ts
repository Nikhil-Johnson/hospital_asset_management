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
    roleLabel: "Super Admin",
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Full access, including settings and audit logs",
  },
  {
    email: "hospital.admin@gmch.example.org",
    fullName: "Dr. Priya Nair",
    role: "HOSPITAL_ADMIN",
    roleLabel: "Hospital Admin",
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Hospital-wide operations and approvals",
  },
  {
    email: "bme.engineer@gmch.example.org",
    fullName: "Rahul Krishnan",
    role: "BME_ENGINEER",
    roleLabel: "BME Engineer",
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Maintenance, calibration, spares and alerts",
  },
  {
    email: "bme.staff@gmch.example.org",
    fullName: "Sneha Thomas",
    role: "BME_STAFF",
    roleLabel: "BME Staff",
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Execute PM schedules and service calls",
  },
  {
    email: "car.hod@gmch.example.org",
    fullName: "Dr. Anil Varma",
    role: "DEPT_HOD",
    roleLabel: "Dept HOD · Cardiology",
    deptCode: "CAR",
    deptName: "Cardiology",
    summary: "Department-scoped dashboard and approvals",
  },
  {
    email: "car.user@gmch.example.org",
    fullName: "Meera Joseph",
    role: "DEPT_USER",
    roleLabel: "Dept User · Cardiology",
    deptCode: "CAR",
    deptName: "Cardiology",
    summary: "Raise indents and report breakdowns",
  },
  {
    email: "biomed.tech@gmch.example.org",
    fullName: "Vinod Kumar",
    role: "TECHNICIAN",
    roleLabel: "Technician",
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Assigned worklist, PM and calibration",
  },
  {
    email: "purchase.officer@gmch.example.org",
    fullName: "Latha Pillai",
    role: "PURCHASE_DEPT",
    roleLabel: "Purchase Officer",
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Indents, purchase orders and vendors",
  },
  {
    email: "accounts.officer@gmch.example.org",
    fullName: "Suresh Babu",
    role: "ACCOUNTS_ADMIN",
    roleLabel: "Accounts Admin",
    deptCode: "BME",
    deptName: "Biomedical Engineering",
    summary: "Payments, procurement finance and reports",
  },
];

export function findDemoAccount(email: string): DemoAccount | undefined {
  return DEMO_ACCOUNTS.find((account) => account.email === email);
}
