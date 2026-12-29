/**
 * Phase 1 is single-tenant (GMCH-01). These constants are display-only;
 * the authoritative values still come from public.hospitals via RLS.
 */
export const HOSPITAL_NAME = "Govt. Medical College Hospital";
export const HOSPITAL_CODE = "GMCH-01";

/**
 * Shared password for the 9 seeded demo identities provisioned by
 * supabase/migrations/003_auth_rls_bridge.sql. Phase 1 presentation only.
 */
export const DEMO_PASSWORD = "Bmamms#2026";

/** Roles whose operational views are restricted to their own department. */
export const DEPARTMENT_SCOPED_ROLES: readonly string[] = ["DEPT_HOD", "DEPT_USER"];
