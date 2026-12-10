# AGENTS.md — BMAMMS

**Biomedical Asset & Maintenance Management System** — Phase 1 (single hospital), Stage 1 complete.
This file is the contract between the database (done) and the React frontend (Stage 2).

| Item | Value |
|---|---|
| Supabase project ref | `kyqhxivgcewsnzsklexi` |
| Region / engine | ap-southeast-1 / PostgreSQL 17.12 |
| Frontend env | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env`) |
| Schema state | 23 tables, 21 enums, 52 triggers, 66 policies, 1 private bucket |
| Migrations | `001_initial_schema.sql`, `002_seed_data.sql`, `003_auth_rls_bridge.sql`, `004_api_grants.sql` |
| Applied versions | `20261210182836` (001), `20261210182931` (002), `20261210191020` (003), `20261210191129` (004) |
| Frontend | Scaffolded — React 19 + Vite 8 + TypeScript + Tailwind v4. See §10. |

---

## 1. Non-negotiable rules

1. **No hard deletes, ever.** `DELETE` is blocked by a `BEFORE DELETE` trigger on every table, no `DELETE` RLS policy exists, and `DELETE` is revoked from `anon` / `authenticated`. Soft-delete with `UPDATE ... SET is_deleted = true`.
2. **Every operational row carries `hospital_id`.** `hospitals` itself is the only exception (it is the anchor). Do not insert child rows without it — RLS will reject them.
3. **`public.users` is not `auth.users`.** `users.auth_user_id` links to `auth.users.id`. Stage 2 provisioned matching auth identities for all 9 seeded users (migration 003) and linked them; they share the demo password documented in §10. New self-signups still need an admin-provisioned `public.users` row.
4. **`permanent_asset_code` is immutable.** Never change it on transfer, relocation, or re-categorisation. Transfers update `current_department_id` / `current_location_id` only.
5. **PM schedules and spare stock are trigger-owned.** Do not insert `pm_schedules` when creating an asset (the trigger does it), and never write `spares_inventory.current_stock` directly — insert into `spare_transactions`.
6. **`audit_logs` is append-only.** No client INSERT/UPDATE/DELETE policies; rows are written by SECURITY DEFINER triggers only.
7. All timestamps are `timestamptz` in UTC. Format in the browser.

---

## 2. Enums (exactly 21, all in `public`)

| Enum | Labels |
|---|---|
| `user_role` | `SUPER_ADMIN`, `HOSPITAL_ADMIN`, `BME_ENGINEER`, `BME_STAFF`, `DEPT_HOD`, `DEPT_USER`, `TECHNICIAN`, `PURCHASE_DEPT`, `ACCOUNTS_ADMIN` |
| `asset_category` | `EQUIPMENT`, `FURNITURE` |
| `risk_level` | `HIGH`, `MEDIUM`, `LOW` |
| `operational_status` | `ACTIVE`, `UNDER_MAINTENANCE`, `EXTERNAL_SERVICE`, `CONDEMNED`, `DISPOSED` |
| `amc_cmc_type` | `NONE`, `WARRANTY`, `AMC`, `CMC` |
| `vendor_type` | `MANUFACTURER`, `SUPPLIER`, `AMC_SERVICE_AGENCY`, `CALIBRATION_LAB` |
| `custom_field_type` | `TEXT`, `NUMBER`, `DATE`, `DROPDOWN` |
| `funding_category` | `PLAN_FUND`, `CSR`, `DONATION`, `HOSPITAL_FUND` |
| `indent_status` | `PENDING_HOD`, `PENDING_PRINCIPAL`, `APPROVED_FOR_PURCHASE`, `REJECTED`, `PO_UPLOADED`, `FULFILLED` |
| `payment_status` | `PENDING`, `PARTIALLY_PAID`, `FULLY_PAID` |
| `pm_schedule_status` | `SCHEDULED`, `OVERDUE`, `COMPLETED`, `ESCALATED_TO_BREAKDOWN` |
| `ticket_priority` | `CRITICAL`, `HIGH`, `NORMAL` |
| `ticket_status` | `OPEN`, `ASSIGNED`, `IN_PROGRESS`, `EXTERNAL_SERVICE`, `RESOLVED`, `CLOSED` |
| `gate_pass_purpose` | `EXTERNAL_REPAIR`, `CALIBRATION`, `DEMO_RETURN` |
| `gate_pass_status` | `OUTWARD`, `RETURNED` |
| `calibration_status` | `VALID`, `DUE_SOON`, `OVERDUE` |
| `spare_txn_type` | `STOCK_IN`, `ISSUED_TO_TICKET`, `ADJUSTMENT` |
| `asset_transfer_status` | `PENDING_HANDOVER`, `PENDING_RECEIPT`, `COMPLETED`, `CANCELLED` |
| `shift_name` | `MORNING`, `EVENING`, `NIGHT`, `FULL_DAY` |
| `decommission_status` | `PENDING_APPROVAL`, `CONDEMNED`, `DISPOSED` |
| `audit_action` | `CREATE`, `UPDATE`, `STATUS_CHANGE`, `APPROVE`, `REJECT`, `TRANSFER`, `SOFT_DELETE` |

Note: `asset_category`, `risk_level`, `ticket_priority`, etc. are shared between master and transactional tables — one enum per concept, not per table.

---

## 3. Tables (23)

All tables: PK `uuid DEFAULT gen_random_uuid()`, `created_at` / `updated_at timestamptz NOT NULL DEFAULT now()`, `updated_at` maintained by `BEFORE UPDATE` trigger (except `audit_logs`). `is_deleted boolean NOT NULL DEFAULT false` unless marked **append-only**.

### Master & organization

| # | Table | PK | Purpose |
|---|---|---|---|
| 1 | `hospitals` | `hospital_id` | Tenant root. **No `hospital_id` column** (exempt). |
| 2 | `buildings_locations` | `location_id` | Building / floor / room-ward. |
| 3 | `departments` | `department_id` | Dept master; `dept_code` unique per hospital (`CAR`, `NEU`, `RAD`, `BME`). |
| 4 | `users` | `user_id` | App user + role; `auth_user_id` links to `auth.users`. |
| 5 | `master_equipment_catalog` | `catalog_id` | Equipment/furniture catalogue; excludes consumables. |
| 6 | `vendors_agencies` | `vendor_id` | Manufacturers, suppliers, AMC agencies, calibration labs. |
| 7 | `custom_field_definitions` | `field_id` | Dynamic asset attributes; `field_key` unique per hospital. |

Columns:
```
hospitals                 hospital_id, name, code, address, city, state, is_active, is_deleted, ts
buildings_locations       location_id, hospital_id, building_name, floor, room_ward_name, is_deleted, ts
departments               department_id, hospital_id, dept_code, dept_name, hod_user_id, is_deleted, ts
users                     user_id, auth_user_id, hospital_id, department_id, full_name, email,
                          mobile, designation, role, is_active, last_login_at, is_deleted, ts
master_equipment_catalog  catalog_id, hospital_id, equipment_name, generic_name, model_no,
                          manufacturer, asset_category, default_risk_level,
                          expected_lifespan_years, is_deleted, ts
vendors_agencies          vendor_id, hospital_id, vendor_name, vendor_type, contact_person,
                          email, phone, address, is_deleted, ts
custom_field_definitions  field_id, hospital_id, field_key, field_label, field_type,
                          options_json, is_required, is_deleted, ts
```
(`ts` = `created_at, updated_at`.)

Unique constraints: `hospitals.code`, `users.email` (global), `departments (hospital_id, dept_code)` where not deleted, `custom_field_definitions (hospital_id, field_key)` where not deleted. `departments.hod_user_id` → `users.user_id` is `DEFERRABLE INITIALLY DEFERRED` (circular pair).

### Central asset master

| # | Table | PK | Purpose |
|---|---|---|---|
| 8 | `assets` | `asset_id` | One row per physical asset. Centre of the model. |

```
assets (31 cols)
  asset_id, hospital_id, permanent_asset_code, qr_code_payload, catalog_id,
  indent_id, po_id, vendor_id, current_department_id, current_location_id,
  asset_category, serial_number, purchase_cost, installation_date, risk_level,
  pm_frequency_per_month, calibration_required, calibration_cycle_months,
  warranty_start_date, warranty_end_date, amc_cmc_type, amc_cmc_end_date,
  insurance_policy_no, insurance_expiry_date, operational_status,
  custom_attributes, is_verified, verified_by, is_deleted, ts
```
- `permanent_asset_code` is globally `UNIQUE` and immutable (e.g. `CAR0028800`).
- `pm_frequency_per_month` is nullable and `CHECK IN (1,2,4)`; `risk_level` drives the default when null.
- `custom_attributes jsonb NOT NULL DEFAULT '{}'` — shape defined by `custom_field_definitions`.
- `purchase_cost numeric(12,2)`, `operational_status` default `ACTIVE`.

### Procurement & finance

| # | Table | PK | Purpose |
|---|---|---|---|
| 9 | `equipment_indents` | `indent_id` | Purchase request + HOD/principal approval chain. |
| 10 | `purchase_orders` | `po_id` | PO raised against an indent. |
| 11 | `asset_payments` | `payment_id` | Milestone payments against a PO. |

```
equipment_indents  indent_id, hospital_id, indent_no, department_id, catalog_id,
                   requested_by, quantity, funding_category, approx_cost, justification,
                   supporting_doc_url, status, hod_approved_by, hod_approved_at,
                   principal_approved_by, principal_approved_at, rejection_remarks,
                   is_deleted, ts
purchase_orders    po_id, hospital_id, indent_id, vendor_id, po_number, po_date,
                   total_amount, po_document_url, uploaded_by, is_deleted, ts
asset_payments     payment_id, hospital_id, po_id, asset_id, milestone_label,
                   amount_paid, payment_date, payment_mode, reference_no,
                   payment_status, recorded_by, is_deleted, ts
```
Indent flow: `PENDING_HOD → PENDING_PRINCIPAL → APPROVED_FOR_PURCHASE → PO_UPLOADED → FULFILLED` (or `REJECTED`). `indent_no` / `po_number` are unique.

### Maintenance, calibration & spares

| # | Table | PK | Purpose |
|---|---|---|---|
| 12 | `pm_schedules` | `schedule_id` | Planned PM occurrences (trigger-generated on asset insert). |
| 13 | `pm_logs` | `pm_log_id` | Completed PM record + checklist JSON. |
| 14 | `breakdown_tickets` | `ticket_id` | Corrective maintenance workflow. |
| 15 | `gate_passes` | `gate_pass_id` | Asset movement out of / back into hospital. |
| 16 | `calibration_records` | `calibration_id` | Calibration certificates and next-due dates. |
| 17 | `spares_inventory` | `spare_id` | Spare part stock levels. |
| 18 | `spare_transactions` | `spare_txn_id` | Append-only stock ledger (no `is_deleted`). |

```
pm_schedules        schedule_id, hospital_id, asset_id, scheduled_date, status,
                    assigned_to, is_deleted, ts
pm_logs             pm_log_id, hospital_id, schedule_id, asset_id, performed_by,
                    performed_at, checklist_summary, remarks, fault_detected,
                    generated_ticket_id, is_deleted, ts
breakdown_tickets   ticket_id, hospital_id, ticket_no, asset_id, department_id,
                    reported_by, assigned_to, priority, fault_description, status,
                    vendor_communication_notes, resolution_notes, downtime_hours,
                    reported_at, resolved_at, closed_by, closed_at, is_deleted, ts
gate_passes         gate_pass_id, hospital_id, gate_pass_no, asset_id, ticket_id,
                    vendor_id, purpose, outward_date, expected_return_date,
                    inward_date, issued_by, status, is_deleted, ts
calibration_records calibration_id, hospital_id, asset_id, agency_id, calibrated_date,
                    next_due_date, certificate_no, certificate_url, status,
                    logged_by, is_deleted, ts
spares_inventory    spare_id, hospital_id, spare_code, spare_name,
                    compatible_catalog_id, current_stock, reorder_level, unit_cost,
                    is_deleted, ts
spare_transactions  spare_txn_id, hospital_id, spare_id, ticket_id, txn_type,
                    quantity, transacted_by, transacted_at, remarks, ts
```
- `spare_transactions.quantity` is `CHECK (quantity <> 0)` — `ADJUSTMENT` may be negative.
- `spares_inventory.current_stock >= 0` is enforced by CHECK **and** the trigger.
- `ticket_no`, `gate_pass_no`, `spare_code` unique.

### Utilization, relocation, disposal & audit

| # | Table | PK | Purpose |
|---|---|---|---|
| 19 | `asset_transfers` | `transfer_id` | Two-way HOD handover / receipt. |
| 20 | `daily_utilization_logs` | `utilization_id` | Shift-level usage — **no patient data**. |
| 21 | `decommissioning_records` | `decommission_id` | Condemnation / disposal workflow. |
| 22 | `audit_logs` | `audit_id` | Append-only audit trail (no `is_deleted`). |
| 23 | `notifications_alerts` | `notification_id` | In-app alerts (no `is_deleted`). |

```
asset_transfers           transfer_id, hospital_id, asset_id, from_department_id,
                          to_department_id, from_location_id, to_location_id,
                          initiated_by, from_hod_ack_by, from_hod_ack_at,
                          to_hod_ack_by, to_hod_ack_at, transfer_status,
                          transfer_reason, effective_from, effective_to,
                          is_deleted, ts
daily_utilization_logs    utilization_id, hospital_id, asset_id, department_id,
                          log_date, shift_name, operating_hours,
                          cases_or_scans_count, logged_by, remarks, is_deleted, ts
decommissioning_records   decommission_id, hospital_id, asset_id, initiated_by, reason,
                          condemnation_doc_url, approved_by, approved_at, status,
                          disposal_date, disposal_method, scrap_value, is_deleted, ts
audit_logs                audit_id, hospital_id, actor_user_id, entity_table, entity_id,
                          action_type, old_values, new_values, ts
notifications_alerts      notification_id, hospital_id, recipient_user_id,
                          recipient_role, title, message, entity_table, entity_id,
                          is_read, ts
```
- `daily_utilization_logs` unique on `(asset_id, log_date, shift_name)` where not deleted.
- `audit_logs.entity_id` is a bare `uuid` (polymorphic via `entity_table`); `actor_user_id` is null for SQL-console/system changes.
- `notifications_alerts.recipient_user_id` **or** `recipient_role` is set — role-targeted alerts (e.g. `BME_ENGINEER`) are supported.

---

## 4. Triggers

### Generic (52 trigger objects / 58 event bindings, all in `public`)

| Trigger | Scope | Behaviour |
|---|---|---|
| `trg_<table>_updated_at` | 22 tables (all except `audit_logs`) | `NEW.updated_at := now()` on UPDATE. |
| `trg_<table>_no_delete` | 22 tables (all except `audit_logs`) | Raises `restrict_violation` on DELETE. |
| `trg_audit_logs_immutable` | `audit_logs` | Raises on UPDATE **and** DELETE. |

### Business triggers

**1. `trg_spare_transactions_apply`** — `AFTER INSERT ON spare_transactions` → `apply_spare_transaction()`
- `STOCK_IN` → `current_stock += quantity`
- `ISSUED_TO_TICKET` → `current_stock -= quantity`, fails if stock insufficient
- `ADJUSTMENT` → `current_stock += quantity` (signed)
- Raises if the spare is missing, quantity is zero, or an issue would go negative.
- After a non-`STOCK_IN` transaction, if `current_stock <= reorder_level`, inserts a `notifications_alerts` row with `recipient_role = 'BME_ENGINEER'`.
- SECURITY DEFINER (stock + alert writes bypass RLS).

**2. `trg_assets_generate_pm`** — `AFTER INSERT ON assets` → `generate_initial_pm_schedules()`
- Only runs for `operational_status = 'ACTIVE'` and `is_deleted = false`.
- Rate = `pm_frequency_per_month` if set, else `HIGH→4`, `MEDIUM→2`, `LOW→1` per month.
- Creates 3 months of `SCHEDULED` rows anchored on `installation_date` (or today), spaced 7/14/21/28 days (4×), 14/28 (2×), 28 (1×).
- **Consequence:** create the asset, then read the generated schedules. Do not insert schedules manually for a new asset.

**3. Audit triggers** — `AFTER INSERT OR UPDATE` on `assets`, `equipment_indents`, `breakdown_tickets`, `asset_transfers`, `decommissioning_records` → `log_audit_event(<pk>)`
- INSERT → `CREATE` (or `TRANSFER` for `asset_transfers`).
- `is_deleted false→true` → `SOFT_DELETE` (takes precedence).
- Indent → `APPROVED_FOR_PURCHASE` / `REJECTED` → `APPROVE` / `REJECT`.
- Status column change → `STATUS_CHANGE`; anything else → `UPDATE`.
- Writes `old_values` / `new_values` as `jsonb`; `actor_user_id` resolved from `auth.uid()`.

---

## 5. RLS & auth model

- **Table privileges (migration 004):** `authenticated` has `SELECT, INSERT, UPDATE` on all 23 tables; `DELETE` stays revoked. `anon` has no table privileges at all (only the `/auth/v1` endpoints). `TRUNCATE/REFERENCES/TRIGGER` were revoked from both roles — `TRUNCATE` bypasses RLS *and* row triggers, so it must never be reachable from the API roles. RLS policies alone are not enough: PostgreSQL checks GRANTs first.
- RLS enabled on all 23 tables. No `DELETE` policy anywhere.
- Phase-1 policies (20 tables): `hospital_scope_select`, `hospital_scope_insert`, `hospital_scope_update`, `TO authenticated`, scoped by `hospital_id = app_current_hospital_id()`. SELECT/UPDATE also require `NOT is_deleted` (soft-deleted rows disappear from the app).
- `audit_logs`: SELECT only.
- `notifications_alerts`: SELECT / INSERT / UPDATE (to flip `is_read`).
- `spare_transactions`: SELECT / INSERT only (ledger).
- `hospitals`: 3 policies; `hospital_id = app_current_hospital_id()`.

**`public.app_current_hospital_id()`** — `STABLE SECURITY DEFINER`, returns `hospitals.hospital_id` where `code = 'GMCH-01'`. This is the Stage-2 swap point:

```sql
-- Stage 2: replace the function body only; all 66 policies follow automatically.
CREATE OR REPLACE FUNCTION public.app_current_hospital_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp AS $$
  SELECT u.hospital_id FROM public.users u WHERE u.auth_user_id = auth.uid() LIMIT 1;
$$;
```

To use the user-scoped version from the frontend, `public.users.auth_user_id` must be populated — it now is for all 9 seeded accounts plus any self-signup the auth context links. Stage 2 deliberately keeps the code-based body so the login-time auto-link can still read/update the unlinked `users` row; swapping first would deadlock (no `auth.uid()` → no hospital → no SELECT/UPDATE policy). Swap in Stage 3 once provisioning is admin-only.

---

## 6. Storage

| Bucket | Public | Limit | MIME |
|---|---|---|---|
| `bmamms-documents` | **no** (private) | 50 MB | `application/pdf`, `image/jpeg`, `image/png`, `image/webp` |

Path convention — **first segment must be the hospital UUID** or RLS rejects it:

```
bmamms-documents/{hospital_id}/purchase_orders/PO-2026-0001.pdf
bmamms-documents/{hospital_id}/calibration_records/CAL-GMCH-2026-0915.pdf
bmamms-documents/{hospital_id}/decommissioning_records/condemnation-<id>.pdf
bmamms-documents/{hospital_id}/indents/<indent_no>-support.pdf
```

Policies: `bmamms_documents_select` / `_insert` / `_update` on `storage.objects`, checking `bucket_id = 'bmamms-documents'` and `(storage.foldername(name))[1] = app_current_hospital_id()::text`. No DELETE policy — storage objects are also never hard-deleted.

Private bucket ⇒ use signed URLs (`createSignedUrl`) for PDFs/certificates.

---

## 7. Seed data reference

**Hospital:** `Govt. Medical College Hospital` — `GMCH-01` — id `10000000-0000-4000-8000-000000000001`.

**Departments:** `CAR` Cardiology (`2000…0001`), `NEU` Neurology (`2000…0002`), `RAD` Radiology (`2000…0003`), `BME` Biomedical Engineering (`2000…0004`). CAR HOD = Dr. Anil Varma. (`MED` is **not** a department; `MED0028000` keeps a legacy code prefix.)

**Locations:** Cardiology Wing / CCU, Neurology Wing / Neuro ICU, Diagnostics Block / CT & Ultrasound Suite, Service Block / BME Workshop.

**Users (9)** — all linked to `auth.users` (migration 003), shared demo password `Bmamms#2026` (Phase 1 only). Login identity = email.

| Role | Email | Name | Department | user_id |
|---|---|---|---|---|
| `SUPER_ADMIN` | `super.admin@gmch.example.org` | Arjun Menon | BME | `4000…0001` |
| `HOSPITAL_ADMIN` | `hospital.admin@gmch.example.org` | Dr. Priya Nair | BME | `4000…0002` |
| `BME_ENGINEER` | `bme.engineer@gmch.example.org` | Rahul Krishnan | BME | `4000…0003` |
| `BME_STAFF` | `bme.staff@gmch.example.org` | Sneha Thomas | BME | `4000…0004` |
| `DEPT_HOD` | `car.hod@gmch.example.org` | Dr. Anil Varma | CAR | `4000…0005` |
| `DEPT_USER` | `car.user@gmch.example.org` | Meera Joseph | CAR | `4000…0006` |
| `TECHNICIAN` | `biomed.tech@gmch.example.org` | Vinod Kumar | BME | `4000…0007` |
| `PURCHASE_DEPT` | `purchase.officer@gmch.example.org` | Latha Pillai | BME | `4000…0008` |
| `ACCOUNTS_ADMIN` | `accounts.officer@gmch.example.org` | Suresh Babu | BME | `4000…0009` |

**Catalogue (8):** Voluson S8 ultrasound, Optima CT660 CT, Trilogy Evo ventilator, BeneHeart R12 ECG, Zoll R Series defibrillator, ICU Fowler bed (FURNITURE), Pacemaker — Dual Chamber, Blood Bank/Pharmacy Refrigerator.

**Vendors (3):** GE HealthCare (MANUFACTURER), MedSupply Agencies (SUPPLIER), BioMed Calibration Labs (CALIBRATION_LAB).

**Assets (6)** — all ACTIVE:

| Code | Item | Dept | Risk | PM/mo | Calibration | PM rows |
|---|---|---|---|---|---|---|
| `CAR0028800` | Pacemaker — Dual Chamber | CAR | HIGH | 4 | 12 mo | 12 (1 completed) |
| `CAR0028801` | GE Voluson S8 Ultrasound | CAR | MEDIUM | 2 | 6 mo | 6 |
| `MED0028000` | Blood Bank/Pharmacy Refrigerator | RAD | MEDIUM | 2 | 12 mo | 6 |
| `NEU0028803` | Philips Trilogy Evo Ventilator | NEU | HIGH | 4 | — | 12 |
| `NEU0028804` | ICU Fowler Bed | NEU | LOW | 1 | — | 3 |
| `RAD0028802` | GE Optima CT660 CT Scanner | RAD | HIGH | 4 | 12 mo | 12 (1 completed) |

**Other seeded rows:** 2 indents (`IND-2026-0001` approved, `IND-2026-0002` pending HOD), 1 PO (`PO-2026-0001`) + 1 part-payment, 2 tickets (`BT-2026-0001` CT `IN_PROGRESS`, `BT-2026-0002` ventilator `EXTERNAL_SERVICE`), 3 spares (`SP-ECG-LEAD-3` 25/10, `SP-VENT-FILTER` 9/10 **low**, `SP-BED-CASTOR` 12/6), 2 spare transactions (STOCK_IN 20, ISSUE 3), 2 PM logs, 2 calibration records (CT `VALID`, ultrasound `DUE_SOON`), 3 utilization logs, 1 low-stock alert, 10 audit rows.

**51 PM schedules** exist from the insert trigger; both seeded PM logs mark their first schedule `COMPLETED`.

---

## 8. Stage 2 notes (React frontend)

**Types:** generate once, commit the file:
```bash
npx supabase gen types typescript --project-id kyqhxivgcewsnzsklexi > src/types/database.ts
```
(equivalent MCP tool: `generate_typescript_types`).

**Client:** `@supabase/supabase-js` with the two `VITE_` vars. No service-role key in the browser.

**Auth bootstrap:** create/link `auth.users` accounts, then `UPDATE public.users SET auth_user_id = ... WHERE email = ...`. Until then, `app_current_hospital_id()` still resolves by hospital code, so RLS returns data for any authenticated session — but role-based UI needs the `users` mapping.

**Gotchas that bite during UI work:**

1. Soft-deleted rows are filtered by RLS — don't add `is_deleted = false` everywhere, but do keep it on joined views.
2. Creating an asset silently creates 3–12 PM rows. Refresh the schedule grid after insert; never POST schedules for a new asset.
3. Inserting `spare_transactions` is the only supported stock mutation; the returned `current_stock` is not in the insert response — re-select the spare.
4. `ISSUED_TO_TICKET` can fail with "insufficient stock" — surface it as a validation error, not a generic 500.
5. `audit_logs` cannot be written by the client; show it read-only (paginate by `created_at desc`).
6. `asset_payments.payment_status` is per-row (milestone), not the PO total.
7. `gate_passes` and `asset_transfers` move assets but do not change `assets.operational_status` automatically — update it in the same flow if the asset leaves the hospital.
8. `pm_frequency_per_month` is nullable on purpose; display the derived risk-based rate rather than "null".
9. Revenue/consumables are out of scope for Phase 1.

**Suggested KPI queries**

```sql
-- Assets by status
select operational_status, count(*) from assets
 where not is_deleted group by 1 order by 2 desc;

-- PM due next 30 days
select count(*) from pm_schedules
 where status = 'SCHEDULED' and not is_deleted
   and scheduled_date <= current_date + 30;

-- Calibration due / overdue
select status, count(*) from calibration_records
 where not is_deleted group by 1;

-- Open tickets by priority
select priority, count(*) from breakdown_tickets
 where status not in ('RESOLVED','CLOSED') and not is_deleted group by 1;

-- Low stock
select spare_code, spare_name, current_stock, reorder_level
  from spares_inventory
 where not is_deleted and current_stock <= reorder_level;
```

---

## 9. Changing the schema

Add a new file, never edit an applied migration:

```
supabase/migrations/003_<change>.sql
```

Apply with the Supabase MCP `apply_migration` tool, then update this file and the seed reference. Use `execute_sql` for read-only queries; `apply_migration` for DDL.

---

## 10. Stage 2 frontend architecture

**Status:** Stage 2 complete — scaffold, Supabase client + generated types, 9-role auth/RBAC, shared shell and live dashboard. Module pages are stubs by design.

| Item | Value |
|---|---|
| Stack | React 19.3 · Vite 8.4 · TypeScript 5.9 (strict) · Tailwind CSS v4 (`@tailwindcss/vite`, no `tailwind.config.js`) |
| Router | `react-router-dom` 7 (declarative `<Routes>`) |
| Supabase | `@supabase/supabase-js` 2.120 — publishable key only, **no service-role key in the browser** |
| Installed, unused until later stages | `recharts`, `qrcode.react`, `jspdf`, `xlsx` (SheetJS 0.20.3 CDN tarball) |
| Scripts | `npm run dev` · `npm run build` (`tsc -b && vite build`) · `npm run typecheck` · `npm run preview` · `npm run types` |

### 10.1 Folder structure

```
D:\Hosptal_Asset_Management_System
├── index.html
├── package.json
├── vite.config.ts                 # react + tailwind plugins, alias "@" → ./src
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── .env                           # VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
├── .env.example                   # adds VITE_ENABLE_DEMO_LOGIN
├── supabase/migrations/           # 001 … 004
└── src/
    ├── main.tsx                   # StrictMode → BrowserRouter → AuthProvider → App
    ├── App.tsx                    # every route + guards
    ├── index.css                  # Tailwind v4 @theme tokens (clinical palette)
    ├── vite-env.d.ts
    ├── config/navigation.ts       # SINGLE SOURCE OF TRUTH: routes + role matrix + labels
    ├── context/AuthContext.tsx    # session, public.users profile, link-on-login, demo login
    ├── components/
    │   ├── auth/ProtectedRoute.tsx    # ProtectedRoute + RequireModule
    │   ├── layout/AppShell.tsx        # sidebar + topbar + Outlet + footer
    │   ├── layout/Sidebar.tsx         # role-filtered nav, user card, logout
    │   ├── layout/Topbar.tsx          # hospital header, search placeholder, quick action
    │   ├── layout/NotificationBell.tsx
    │   └── ui/{Card,Badge,StatCard,Feedback}.tsx
    ├── hooks/
    │   ├── useDashboardStats.ts   # phase-1 KPI counts, dept scoping
    │   └── useNotifications.ts    # alerts by user OR role, mark-all-read
    ├── lib/
    │   ├── supabase.ts            # ← import { supabase } from "@/lib/supabase"
    │   ├── env.ts                 # fails fast on missing VITE_ vars
    │   ├── constants.ts           # hospital name/code, demo password, dept-scoped roles
    │   ├── demoAccounts.ts        # 9 seeded accounts for the login panel
    │   └── format.ts              # dates, relative time, initials
    ├── pages/
    │   ├── Login.tsx              # email/password + sign-up + one-click role tester
    │   ├── Dashboard.tsx          # live KPI cards
    │   ├── StubPage.tsx           # "Ready for Stage 3/4/5" placeholders
    │   ├── NotAuthorized.tsx      # UI 403 for role-gated routes
    │   └── NotFound.tsx
    └── types/
        ├── database.ts            # generated, do not hand-edit
        └── bmamms.ts              # Row/Insert aliases for all 23 tables + all 21 enums
```

### 10.2 Routes

| Path | Component | Allowed roles |
|---|---|---|
| `/login` | `Login` | public |
| `/` | redirect → `/dashboard` | authenticated |
| `/dashboard` | `Dashboard` (live) | all 9 |
| `/assets` | stub · Stage 3 | all 9 |
| `/masters` | stub · Stage 3 | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, PURCHASE_DEPT |
| `/procurement` | stub · Stage 3 | SUPER_ADMIN, HOSPITAL_ADMIN, DEPT_HOD, DEPT_USER, PURCHASE_DEPT, ACCOUNTS_ADMIN |
| `/transfers` | stub · Stage 4 | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, DEPT_HOD |
| `/pm` | stub · Stage 4 | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, DEPT_HOD, TECHNICIAN |
| `/tickets` | stub · Stage 4 | all except PURCHASE_DEPT, ACCOUNTS_ADMIN |
| `/calibration` | stub · Stage 4 | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, TECHNICIAN |
| `/spares` | stub · Stage 4 | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, TECHNICIAN, PURCHASE_DEPT |
| `/utilization` | stub · Stage 4 | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, DEPT_HOD, DEPT_USER, TECHNICIAN |
| `/reports` | stub · Stage 5 | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, DEPT_HOD, PURCHASE_DEPT, ACCOUNTS_ADMIN |
| `/settings` | stub · Stage 5 | SUPER_ADMIN, HOSPITAL_ADMIN |
| `*` | `NotFound` | public |

`+ Create Service Call` (topbar, links to `/tickets?new=1`) is shown to every role except PURCHASE_DEPT and ACCOUNTS_ADMIN. A disallowed path renders `NotAuthorized` (a visible 403), not a silent redirect.

### 10.3 `useAuth()` contract

```ts
type AuthStatus = "loading" | "unauthenticated" | "authenticated" | "profile_missing";
type AuthResult = { ok: boolean; message?: string; needsConfirmation?: boolean };

type AuthContextValue = {
  status: AuthStatus;
  session: Session | null;
  authUser: AuthUser | null;          // Supabase auth user
  appUser: UserRow | null;            // public.users row (role, hospital_id, department_id)
  role: UserRole | null;
  hospitalId: string | null;
  departmentId: string | null;
  hospitalName: string;               // "Govt. Medical College Hospital"
  hospitalCode: string;               // "GMCH-01"
  demoLoginEnabled: boolean;
  notice: string | null;
  signInWithPassword(email: string, password: string): Promise<AuthResult>;
  signUpWithPassword(email: string, password: string, fullName?: string): Promise<AuthResult>;
  signInAsDemoRole(email: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  refreshAppUser(): Promise<void>;
  hasRole(...roles: UserRole[]): boolean;
  canAccess(navKey: NavKey): boolean;
};
```

Behaviour:
1. `getSession()` + `onAuthStateChange` (deferred via `setTimeout(0)` so Supabase's auth lock is released).
2. On a session, `SELECT * FROM public.users WHERE email = <auth email>`.
   - `auth_user_id IS NULL` → `UPDATE users SET auth_user_id = auth.uid()` (allowed by the existing scope policy).
   - already linked to this uid → proceed.
   - linked to a different uid → sign out with an explicit message.
   - no row → `status = "profile_missing"` screen.
3. Sign-up creates the auth user only. If no `public.users` row exists, the user sees "no profile — contact an admin" and is signed out. Email confirmation may be enabled in the project; seeded accounts are pre-confirmed so the role tester never hits it.
4. Demo login = `signOut({ scope: "local" })` → `signInWithPassword(email, DEMO_PASSWORD)`.

### 10.4 Seeded login accounts (Quick Role Login panel)

Password for all nine: **`Bmamms#2026`** (constant `DEMO_PASSWORD`, demo-only, shipped in the bundle).

| Role | Email | Department |
|---|---|---|
| `SUPER_ADMIN` | `super.admin@gmch.example.org` | BME |
| `HOSPITAL_ADMIN` | `hospital.admin@gmch.example.org` | BME |
| `BME_ENGINEER` | `bme.engineer@gmch.example.org` | BME |
| `BME_STAFF` | `bme.staff@gmch.example.org` | BME |
| `DEPT_HOD` | `car.hod@gmch.example.org` | CAR |
| `DEPT_USER` | `car.user@gmch.example.org` | CAR |
| `TECHNICIAN` | `biomed.tech@gmch.example.org` | BME |
| `PURCHASE_DEPT` | `purchase.officer@gmch.example.org` | BME |
| `ACCOUNTS_ADMIN` | `accounts.officer@gmch.example.org` | BME |

`VITE_ENABLE_DEMO_LOGIN=false` hides the panel (panel is visible when unset). Before any real deployment: rotate/disable these accounts.

### 10.5 Dashboard data & scoping

`useDashboardStats(appUser)` issues `count: "exact", head: true` queries:

| Card | Table | Filter |
|---|---|---|
| Assets tracked | `assets` | `operational_status = ACTIVE`, plus `UNDER_MAINTENANCE`/`EXTERNAL_SERVICE` and total |
| Open service calls | `breakdown_tickets` | `status NOT IN (RESOLVED, CLOSED)`, `priority = CRITICAL` |
| Indents awaiting approval | `equipment_indents` | `status IN (PENDING_HOD, PENDING_PRINCIPAL)` |
| PM due in 30 days | `pm_schedules` | `status = SCHEDULED` and `scheduled_date <= today+30`; `OVERDUE` count |
| Low-stock spares | `spares_inventory` | `current_stock <= reorder_level` (**column compare done client-side** — PostgREST cannot compare two columns) |

- Department-scoped for `DEPT_HOD`, `DEPT_USER`, `TECHNICIAN`; hospital-wide for the other six.
- `pm_schedules` and `spares_inventory` have no `department_id` → the hook first resolves the department's `asset_id[]` and filters with `IN (...)`. An empty asset list short-circuits to 0.
- `TECHNICIAN` is also matched via `assigned_to = user_id` on tickets (the seeded technician is in BME, which owns no assets — department-only scoping would show zeros).
- `notifications_alerts` is queried as `recipient_user_id = uid OR recipient_role = role`, which is what surfaces the seeded `SP-VENT-FILTER` low-stock alert to `BME_ENGINEER` and the admins.

### 10.6 Auth/RLS notes that matter for Stage 3

- **Migration 003** created 9 confirmed `auth.users` + `auth.identities` rows (bcrypt via `extensions.crypt`) and linked `public.users.auth_user_id`. Idempotent; only touches unlinked users. `confirmed_at` is a **generated column** — insert `email_confirmed_at` only.
- **Migration 004** granted `SELECT/INSERT/UPDATE` to `authenticated` on all 23 tables (Stage 1 had revoked `DELETE` but never granted the rest, so every REST call returned `42501 permission denied`). It also revoked `TRUNCATE/REFERENCES/TRIGGER` from `anon`/`authenticated` and left `anon` with no table privileges.
- `app_current_hospital_id()` is still the **code-based GMCH-01** body, so RLS is hospital-scoped: a DEPT_HOD can still read other departments via direct API calls. Role gating is UI-level until the Stage 3 function swap (see §5).
- `audit_logs` and `spare_transactions` remain read-only from the client by policy; the client never writes audit rows.
- Types are generated, not hand-written: `npx supabase gen types typescript --project-id kyqhxivgcewsnzsklexi > src/types/database.ts` (needs a Supabase access token) or MCP `generate_typescript_types`.

### 10.7 Adding a Stage 3 module

1. Add the page under `src/pages/<module>/`.
2. In `src/config/navigation.ts`, set that item's `stage` and keep the path unchanged (routes are generated from `NAV_ITEMS`).
3. In `src/App.tsx`, replace the `StubPage` element for that route with the new page — the guard, sidebar entry and active states come for free.
4. Use `RowOf<"table">` / `InsertOf<"table">` from `src/types/bmamms.ts` and `supabase` from `src/lib/supabase.ts`.
5. Never insert `pm_schedules` for a new asset, never write `spares_inventory.current_stock`, and soft-delete with `UPDATE ... is_deleted = true`.

### 10.8 Verification

```bash
npm run typecheck   # tsc -b --noEmit
npm run build       # tsc -b && vite build → dist/
npm run dev         # http://localhost:5173
```

Smoke-tested against the live project: password grant for all 9 accounts, `assets` (6 rows), `pm_schedules` (39 due ≤30d), `spares_inventory` (1 low stock), `notifications_alerts` (1 role-targeted alert), and CAR-scoped assets (2) as `car.hod@gmch.example.org`.
