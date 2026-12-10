# AGENTS.md — BMAMMS

**Biomedical Asset & Maintenance Management System** — Phase 1 (single hospital), Stage 1 complete.
This file is the contract between the database (done) and the React frontend (Stage 2).

| Item | Value |
|---|---|
| Supabase project ref | `kyqhxivgcewsnzsklexi` |
| Region / engine | ap-southeast-1 / PostgreSQL 17.12 |
| Frontend env | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env`) |
| Schema state | 23 tables, 21 enums, 52 triggers, 66 policies, 1 private bucket |
| Migrations | `supabase/migrations/001_initial_schema.sql`, `002_seed_data.sql` |
| Applied versions | `20261210182836` (001), `20261210182931` (002) |
| Frontend | **Not scaffolded yet.** Stage 2 work. |

---

## 1. Non-negotiable rules

1. **No hard deletes, ever.** `DELETE` is blocked by a `BEFORE DELETE` trigger on every table, no `DELETE` RLS policy exists, and `DELETE` is revoked from `anon` / `authenticated`. Soft-delete with `UPDATE ... SET is_deleted = true`.
2. **Every operational row carries `hospital_id`.** `hospitals` itself is the only exception (it is the anchor). Do not insert child rows without it — RLS will reject them.
3. **`public.users` is not `auth.users`.** `users.auth_user_id` links to `auth.users.id`; it is `NULL` for all 9 seeded users until Stage 2 provisions real auth accounts.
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

To use it from the frontend, `public.users.auth_user_id` must be populated. Seeded users have `NULL` until auth accounts are created and linked (match on email, then update `auth_user_id`).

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

**Users (9)** — all `auth_user_id = NULL`, passwordless until Stage 2. Login identity = email.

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
