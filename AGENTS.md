# AGENTS.md — BMAMMS

**Biomedical Asset & Maintenance Management System** · Phase 2 multi-hospital platform.
Sections 10–14 preserve earlier implementation notes. Follow §§5 and 15 for current scope and access. See §16 for the public portal and login layout.

| Item | Value |
|---|---|
| Supabase project ref | `kyqhxivgcewsnzsklexi` |
| Region / engine | ap-southeast-1 / PostgreSQL 17.12 |
| Frontend env | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env`) |
| Schema state | 23 tables, 21 enums, 81 triggers, 66 policies, 1 private bucket |
| Migrations | `001_initial_schema.sql`, `002_seed_data.sql`, `003_auth_rls_bridge.sql`, `004_api_grants.sql`, `005_custom_field_boolean.sql`, `006_multi_hospital_phase2.sql`, `007_hospital_onboarding.sql` |
| Applied versions | `20261210182836` (001), `20261210182931` (002), `20261210191020` (003), `20261210191129` (004), `20261210213234` (005), `20261229192657` (006), `20261229192756` (007) |
| Frontend | Phase 2 hospital switcher, executive overview, hospital onboarding, scoped operations, audit and all 13 reports. |

---

## 1. Non-negotiable rules

1. **No hard deletes, ever.** `DELETE` is blocked by a `BEFORE DELETE` trigger on every table, no `DELETE` RLS policy exists, and `DELETE` is revoked from `anon` / `authenticated`. Use the authorized `archive_hospital_record` RPC for supported soft deletes.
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
| `custom_field_type` | `TEXT`, `NUMBER`, `DATE`, `DROPDOWN`, `BOOLEAN` |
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
hospitals                 hospital_id, name, code, address, city, state, contact_email, is_active, is_deleted, ts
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
- `permanent_asset_code` is unique per hospital and immutable (e.g. `CAR0028800`).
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
Indent flow: `PENDING_HOD → PENDING_PRINCIPAL → APPROVED_FOR_PURCHASE → PO_UPLOADED → FULFILLED` (or `REJECTED`). `indent_no` / `po_number` are unique per hospital.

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
- `ticket_no`, `gate_pass_no`, `spare_code` unique per hospital.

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

### Generic (81 public triggers including business and scope guards)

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

- RLS is enabled on all 23 tables. The 66 policies in migration 006 combine tenant and role checks. No anonymous table access or client DELETE/TRUNCATE. Audit is read-only and the stock ledger allows inserts only alongside reads.
- Call `link_current_auth_user()` without arguments. It verifies the current UID and confirmed email, locks the matching active profile, and links only an unclaimed profile. Never link by browser UPDATE. An administrator must provision the app profile. Keep privileged Auth operations outside the client.
- `app_current_hospital_id()`, `app_current_role()` and `app_current_department_id()` resolve an active, non-deleted profile by `auth.uid()`. Only `app_is_super_admin()` permits cross-hospital access. The central user's home stays GMCH-01. Department roles have restricted operational visibility, including HOD transfer receipt access. Technicians see their whole hospital.
- Triggers check hospital references and enforce protected fields, immutable codes and workflow rules. The audit hospital comes from the affected record. Preserve the signed-in actor even when working in another hospital.
- The six business identifiers (asset, indent, PO, ticket, gate pass and spare) are unique within each hospital including archived rows. Hospital codes and case-insensitive user emails are global. Only one non-deleted SUPER_ADMIN is allowed.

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

Policies: `bmamms_documents_select` / `_insert` / `_update` on `storage.objects`, checking `bucket_id = 'bmamms-documents'` and requiring the home hospital UUID as the first folder, or an existing visible hospital UUID for the central administrator. No DELETE policy — storage objects are also never hard-deleted.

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

> **Snapshot note:** the rows and counts above describe the initial `002_seed_data.sql` seed only; live database counts will differ once demo/test records are created through the app.

---

## 8. Stage 2 notes (React frontend)

**Types:** generate once, commit the file:
```bash
npx supabase gen types typescript --project-id kyqhxivgcewsnzsklexi > src/types/database.ts
```
(equivalent MCP tool: `generate_typescript_types`).

**Client:** `@supabase/supabase-js` with the two `VITE_` vars. No service-role key in the browser.

**Auth bootstrap** follows §5. Regenerate types after every applied schema change.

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
supabase/migrations/008_<change>.sql
```

Apply with the Supabase MCP `apply_migration` tool, then update this file and the seed reference. Use `execute_sql` for read-only queries; `apply_migration` for DDL.

---

## 10. Stage 2 frontend architecture

**Status:** Stage 2 shell (scaffold, Supabase client + generated types, 9-role auth/RBAC, shared shell, live dashboard) with every later module layered on top. Stage 3 built `/masters`, `/procurement` and `/assets` (§11); Stage 4 built `/pm`, `/tickets`, `/calibration`, `/spares`, `/transfers` and `/utilization` (§12); Stage 5 built `/reports` and `/settings` (§13). No stub pages remain — `src/pages/StubPage.tsx` was deleted and `NavItem.stage` was removed.

| Item | Value |
|---|---|
| Stack | React 19.3 · Vite 8.4 · TypeScript 5.9 (strict) · Tailwind CSS v4 (`@tailwindcss/vite`, no `tailwind.config.js`) |
| Router | `react-router-dom` 7 (declarative `<Routes>`) |
| Supabase | `@supabase/supabase-js` 2.120 — publishable key only, **no service-role key in the browser** |
| Installed | `qrcode.react`, `xlsx`, `recharts`, `jspdf` and `lucide-react` — all five are used (asset QR/import, charts, PDF export and icons) |
| Scripts | `npm run dev` · `npm run build` (`tsc -b && vite build`) · `npm run typecheck` · `npm run preview` · `npm run types` |

### 10.1 Folder structure

```
D:\Hosptal_Asset_Management_System
├── index.html
├── package.json
├── vite.config.ts                 # react + tailwind plugins, alias "@" → ./src
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── opencode.json                  # Supabase MCP config
├── .env                           # VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
├── .env.example                   # adds VITE_ENABLE_DEMO_LOGIN
├── public/images/{slide-pm,slide-registry,slide-spares}.jpg  # login carousel images
├── supabase/migrations/           # 001 … 007
└── src/
    ├── main.tsx                   # StrictMode → BrowserRouter → AuthProvider → App
    ├── App.tsx                    # every route + guards
    ├── index.css                  # Tailwind v4 @theme tokens, nav-glass / overview / Recharts focus CSS
    ├── vite-env.d.ts
    ├── config/navigation.ts       # SINGLE SOURCE OF TRUTH: routes + NAV_SECTIONS + role matrix + labels
    ├── context/AuthContext.tsx    # session, public.users profile, link-on-login, demo login
    ├── components/
    │   ├── auth/ProtectedRoute.tsx    # ProtectedRoute + RequireModule
    │   ├── documents/DocumentLink.tsx # signed-URL opener for private bucket paths
    │   ├── layout/{AppShell,Topbar,NotificationBell}.tsx  # shell, frosted nav dropdowns, alerts
    │   └── ui/{Badge,Card,Feedback,Form,Modal,StatCard,SummaryTile,Tabs}.tsx
    ├── hooks/
    │   ├── useInitialLoad.ts      # initial-load flag; keeps data mounted during refreshes
    │   ├── useDashboardStats.ts   # KPI counts, dept scoping, local-date 30-day window
    │   ├── useDashboardOverview.ts # two-wave read-only snapshot for the dashboard tabs
    │   ├── useNotifications.ts    # alerts by user OR role, mark-all-read
    │   ├── useMastersData.ts      # catalogue + vendor CRUD, breakdown stats
    │   ├── useProcurementData.ts  # role-scoped indents, POs, payments
    │   ├── useAssetsData.ts       # asset register, registration, verification
    │   ├── use{Pm,Tickets,Calibration,Spares,Transfers,Utilization}Data.ts   # Stage 4
    │   ├── useReportsData.ts      # one read-only dataset for all 13 reports
    │   ├── useSettingsData.ts     # structure + custom fields + users writes
    │   └── useAuditLogs.ts        # paginated/filtered audit_logs reads
    ├── lib/
    │   ├── supabase.ts            # ← import { supabase } from "@/lib/supabase"
    │   ├── env.ts                 # fails fast on missing VITE_ vars
    │   ├── constants.ts           # hospital name/code, demo password, dept-scoped roles
    │   ├── demoAccounts.ts        # 17 seeded accounts for the login panel
    │   ├── display.ts             # canonical enum label/tone glossary + displayMessage
    │   ├── errors.ts              # PostgREST/Postgres → user-facing copy
    │   ├── storage.ts             # upload + signed URL helpers (bmamms-documents)
    │   ├── assetCodes.ts          # permanent code / indent no / QR payload
    │   ├── docNumbers.ts          # ticket / gate-pass numbers
    │   ├── tickets.ts             # createBreakdownTicket shared flow
    │   ├── exports.ts             # CSV / XLSX / PDF report exports + chart capture
    │   ├── audit.ts               # audit old/new JSON normalisation + diff
    │   └── format.ts              # dates, currency, expiry state, initials, local-date helpers
    ├── pages/
    │   ├── Login.tsx              # split login/sign-up + photo carousel + demo role tester
    │   ├── Dashboard.tsx          # tabbed KPI overview; "New service call" header action
    │   ├── NotAuthorized.tsx      # UI 403 for role-gated routes
    │   ├── NotFound.tsx
    │   ├── dashboard/
    │   │   ├── DashboardKpiStrip.tsx   # role-filtered clickable KPI strip
    │   │   ├── DashboardTabs.tsx       # six role-filtered tabs with keyboard roving
    │   │   ├── dashboardModel.ts       # pure model builders, local-date helpers, chart palette
    │   │   ├── DashboardWidgets.tsx    # tickets, procurement, spares, transfers widgets
    │   │   ├── EquipmentWidgets.tsx    # assets/PM/calibration widgets + asset readiness strip
    │   │   ├── MaintenanceDonut.tsx    # Priorities tab maintenance donut card
    │   │   ├── NeedsAttention.tsx      # open calls + pending indents queue + modal
    │   │   ├── PrioritiesTab.tsx       # Needs attention + Maintenance two-column tab
    │   │   └── UtilizationWidget.tsx   # stacked daily utilization chart + period picker
    │   ├── masters/{MastersPage,CatalogTab,VendorsTab}.tsx
    │   ├── procurement/{ProcurementPage,IndentsTab,PurchaseOrdersTab,PaymentsTab}.tsx
    │   ├── assets/{AssetsPage,RegisterAssetModal,BulkImportModal,AssetDetailModal}.tsx
    │   ├── pm/{PmPage,CompletePmModal}.tsx
    │   ├── tickets/{TicketsPage,CreateServiceCallModal,TicketDetailModal}.tsx
    │   ├── calibration/{CalibrationPage,RecordCalibrationModal}.tsx
    │   ├── spares/{SparesPage,SpareModals}.tsx
    │   ├── transfers/{TransfersPage,InitiateTransferModal,DecommissionModals}.tsx
    │   ├── utilization/{UtilizationPage,LogShiftModal}.tsx
    │   ├── reports/{ReportsPage,ReportChart}.tsx + reportDefinitions.ts
    │   └── settings/{SettingsPage,StructureTab,CustomFieldsTab,UsersTab,AuditLogsTab,AuditDiff}.tsx
    └── types/
        ├── database.ts            # generated, do not hand-edit
        └── bmamms.ts              # Row/Insert aliases for all 23 tables + all 21 enums
```

### 10.2 Routes

| Path | Component | Allowed roles |
|---|---|---|
| `/` | `PortalLayout` → `Landing` | public, authenticated sessions redirect to `/dashboard` |
| `/login` | `PortalLayout` → `Login` | public, authenticated sessions redirect to `/dashboard` |
| `/dashboard` | `Dashboard` (live) | all 9 |
| `/assets` | `AssetsPage` (live) | all 9 |
| `/masters` | `MastersPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, PURCHASE_DEPT |
| `/procurement` | `ProcurementPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, DEPT_HOD, DEPT_USER, PURCHASE_DEPT, ACCOUNTS_ADMIN |
| `/transfers` | `TransfersPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, DEPT_HOD |
| `/pm` | `PmPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, DEPT_HOD, TECHNICIAN |
| `/tickets` | `TicketsPage` (live) | all except PURCHASE_DEPT, ACCOUNTS_ADMIN |
| `/calibration` | `CalibrationPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, TECHNICIAN |
| `/spares` | `SparesPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, TECHNICIAN, PURCHASE_DEPT |
| `/utilization` | `UtilizationPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, DEPT_HOD, DEPT_USER, TECHNICIAN |
| `/reports` | `ReportsPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, DEPT_HOD, PURCHASE_DEPT, ACCOUNTS_ADMIN |
| `/settings` | `SettingsPage` (live) | SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER (Audit Logs only) |
| `*` | `NotFound` | public |

**New service call location & gate:** the `New service call` button (Plus icon + label, links to `/tickets?new=1`) lives in the **`Dashboard` page header**, not the `Topbar`. It is rendered only when `role` is in `CREATE_SERVICE_CALL_ROLES` (`src/config/navigation.ts`) = `SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, DEPT_HOD, DEPT_USER`. The same constant gates the create modal on `/tickets`; `TECHNICIAN` and other roles can still work calls assigned/visible to them. The navigation and account menu both link to Settings for eligible users. A disallowed path renders `NotAuthorized` (a visible 403), not a silent redirect.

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
  hospitalName: string;               // active hospital or All Hospitals
  hospitalCode: string;               // active hospital code or empty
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
2. Resolve the authenticated profile via `link_current_auth_user()` as described in §5.
3. Sign-up creates the auth user only. If no `public.users` row exists, the user sees "no profile — contact an admin" and is signed out. Email confirmation may be enabled in the project; seeded accounts are pre-confirmed so the role tester never hits it.
4. Demo login = `signOut({ scope: "local" })` → `signInWithPassword(email, DEMO_PASSWORD)`.
5. On sign-in replay (`SIGNED_IN` / `TOKEN_REFRESHED` / `INITIAL_SESSION` — including Supabase's visibility-recovery replay when returning to a tab), `applySession` reuses the cached `public.users` profile when `auth_user_id` and email match and accepts refreshed session tokens without re-querying or re-linking the profile. No dashboard data is re-fetched by a focus/visibility listener.

### 10.4 Seeded login accounts (Quick Role Login panel)

Demo password for both hospitals in §7 and §15: **`Bmamms#2026`** (constant `DEMO_PASSWORD`, demo-only, shipped in the bundle).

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

Only `VITE_ENABLE_DEMO_LOGIN=true` enables Quick Role Login. Disable it and rotate or disable all demo accounts before deployment.

### 10.5 Dashboard data & scoping

`useDashboardStats(appUser)` issues `count: "exact", head: true` queries that feed the clickable KPI strip (`DashboardKpiStrip`):

| KPI label | Table | Filter |
|---|---|---|
| Active assets | `assets` | `operational_status = ACTIVE`, plus `UNDER_MAINTENANCE`/`EXTERNAL_SERVICE` and total |
| Open calls | `breakdown_tickets` | `status NOT IN (RESOLVED, CLOSED)`, `priority = CRITICAL` |
| Pending indents | `equipment_indents` | `status IN (PENDING_HOD, PENDING_PRINCIPAL)` |
| Maintenance due | `pm_schedules` | `status = SCHEDULED` and `scheduled_date <= today+30` (local date via `localIsoInDays`); `OVERDUE` count |
| Low-stock spares | `spares_inventory` | `current_stock <= reorder_level` (**column compare done client-side** — PostgREST cannot compare two columns) |

- Each KPI metric is shown only when the role's `ROLE_MATRIX` can open the related module; clicking a KPI switches to the matching dashboard tab.
- Only `DEPT_HOD` and `DEPT_USER` are department-scoped. The other seven roles have hospital-wide scope within their allowed modules.
- PM counts use the department’s asset IDs and return zero for an empty list. Spare stock is hospital-wide.
- `TECHNICIAN` remains in BME and sees hospital-wide metrics and tickets regardless of assignment.
- `notifications_alerts` is queried by `useNotifications` as `recipient_user_id = uid OR recipient_role = role`, which is what surfaces the seeded `SP-VENT-FILTER` low-stock alert to `BME_ENGINEER` and the admins.

`useDashboardOverview(hospitalId, appUser)` supplies the tabbed Overview Dashboard widgets with a read-only snapshot: wave 1 loads departments, catalogue and assets (with location join); wave 2 loads only the module tables for modules the role can open (`pm_schedules`, `calibration_records`, `breakdown_tickets`, `equipment_indents`, `purchase_orders`, `spares_inventory`, `asset_transfers`, `decommissioning_records`, `daily_utilization_logs`). It applies the same `DEPARTMENT_SCOPED_ROLES` scoping and the purchase/accounts indent-status restriction; POs are filtered to visible indent IDs. It performs no writes.

### 10.6 Auth/RLS notes that matter for Stage 3

- **Migration 003** created 9 confirmed `auth.users` + `auth.identities` rows (bcrypt via `extensions.crypt`) and linked `public.users.auth_user_id`. Idempotent; only touches unlinked users. `confirmed_at` is a **generated column** — insert `email_confirmed_at` only.
- **Migration 004** granted `SELECT/INSERT/UPDATE` to `authenticated` on all 23 tables (Stage 1 had revoked `DELETE` but never granted the rest, so every REST call returned `42501 permission denied`). It also revoked `TRUNCATE/REFERENCES/TRIGGER` from `anon`/`authenticated` and left `anon` with no table privileges.
- Migrations 006 and 007 supersede the original scope and linking logic. See §5.
- `audit_logs` and `spare_transactions` remain read-only from the client by policy; the client never writes audit rows.
- Types are generated, not hand-written: `npx supabase gen types typescript --project-id kyqhxivgcewsnzsklexi > src/types/database.ts` (needs a Supabase access token) or MCP `generate_typescript_types`.

### 10.7 Adding a module

1. Add the page under `src/pages/<module>/`.
2. In `src/config/navigation.ts`, add the `NAV_ITEMS` entry and the roles in `ROLE_MATRIX`; keep existing paths unchanged.
3. In `src/App.tsx`, add a guarded `<Route>` with `<RequireModule navKey="…">` — the top navigation entry and active states come for free.
4. Use `RowOf<"table">` / `InsertOf<"table">` from `src/types/bmamms.ts` and `supabase` from `src/lib/supabase.ts`.
5. Never insert `pm_schedules` for a new asset, never write `spares_inventory.current_stock`, and soft-delete with `UPDATE ... is_deleted = true`.

### 10.8 Verification

```bash
npm run typecheck   # tsc -b --noEmit
npm run build       # tsc -b && vite build → dist/
npm run dev         # http://localhost:5173
```

Smoke-tested against the live project: password grant for all 9 accounts, `assets` (6 rows), `pm_schedules` (39 due ≤30d), `spares_inventory` (1 low stock), `notifications_alerts` (1 role-targeted alert), and CAR-scoped assets (2) as `car.hod@gmch.example.org`.

---

## 11. Stage 3 Modules Built

**Status:** complete. No database migration was needed — Stage 3 is a frontend layer over the Stage-1 schema, the `bmamms-documents` bucket and the existing RLS policies. Stage 4 must not rebuild these modules; it should reuse the hooks, form primitives and document helpers below.

### 11.1 Routes and role access

| Path | Page | Notes |
|---|---|---|
| `/masters` | `src/pages/masters/MastersPage.tsx` | Tabs: equipment/furniture catalogue + vendors. Edit: SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER. PURCHASE_DEPT read-only. |
| `/procurement` | `src/pages/procurement/ProcurementPage.tsx` | Tabs: indents, purchase orders, payment milestones. |
| `/assets` | `src/pages/assets/AssetsPage.tsx` | Central register, single stock-in, verification, soft-delete, QR sticker, bulk import. |

`ROLE_MATRIX` change: `BME_ENGINEER` now includes `procurement` (read-only). Payments tab is rendered **only** for `ACCOUNTS_ADMIN` and `SUPER_ADMIN`; PO upload is limited to `PURCHASE_DEPT` and `SUPER_ADMIN`.

Indent visibility:

| Role | Scope |
|---|---|
| `DEPT_USER`, `DEPT_HOD` | `department_id = appUser.department_id` |
| `HOSPITAL_ADMIN`, `BME_ENGINEER`, `SUPER_ADMIN` | all hospital indents |
| `PURCHASE_DEPT`, `ACCOUNTS_ADMIN` | `APPROVED_FOR_PURCHASE`, `PO_UPLOADED`, `FULFILLED` |

Department-scoped roles also see only POs linked to their visible indents (filtered in `useProcurementData`).

### 11.2 New shared libraries

| File | Contract |
|---|---|
| `src/lib/storage.ts` | `uploadHospitalDocument({hospitalId, folder, file, nameHint})` → `{path, fileName}`; validates 50 MB / PDF-JPEG-PNG-WebP; writes `{hospital_id}/{folder}/{timestamp}-{name}`. `getSignedDocumentUrl(path)` and `openDocument(path)` (synchronous popup then signed URL). `DOCUMENT_BUCKET = "bmamms-documents"`. |
| `src/lib/assetCodes.ts` | `nextPermanentAssetCode(hospitalId, deptCode)` → `<DEPT><7-digit>` scanning existing codes for the prefix (`CAR0028802` style). `nextIndentNumber(hospitalId)` → `IND-YYYY-NNNN`. `buildQrPayload` / `qrValueForAsset`. |
| `src/lib/display.ts` | Enum → label + badge-tone maps for risk, operational status, indent status, payment status, AMC/CMC, vendor types, roles, funding. |
| `src/lib/errors.ts` | `friendlyError()` converts PostgREST/Postgres errors (23505, 42501, FK/check, network) into user-facing copy. |
| `src/lib/format.ts` | Added `formatCurrency`, `formatDateTime`, `todayIso`, `addMonthsIso`, `expiryState`, `humanizeEnum`, `sanitizeFileName`. |

### 11.3 New UI / document primitives

| File | Contract |
|---|---|
| `src/components/ui/Form.tsx` | `inputClass`, `selectClass`, `textareaClass`, `Field`, `Button`, `FormGrid`, `FormSection`. Reuse these for Stage 4 forms. |
| `src/components/ui/Modal.tsx` | Portal-based `Modal` (Escape/backdrop close, body scroll lock, size variants) and `ConfirmDialog`. |
| `src/components/ui/Tabs.tsx` | Generic `Tabs` with badges/icons used by `/masters` and `/procurement`. |
| `src/components/documents/DocumentLink.tsx` | `<DocumentLink path label>` opens a private bucket path through a fresh signed URL and handles per-link errors. Use for every future PDF (`calibration_records`, `decommissioning_records`). |

### 11.4 Data hooks

| Hook | Returns / actions |
|---|---|
| `useMastersData(hospitalId)` | `catalogs` enriched with `registered_assets` and historical `breakdown_count` (tickets joined via assets), `vendors`; `createCatalog`, `updateCatalog`, `softDeleteCatalog`, `createVendor`, `updateVendor`, `softDeleteVendor`. |
| `useProcurementData({hospitalId, appUser, canViewPayments})` | Role-scoped enriched `indents`, `purchaseOrders`, `payments`; lookups (`catalogs`, `vendors`, `departments`, `assets` minimal); `raiseIndent`, `approveIndent`, `rejectIndent`, `createPurchaseOrder`, `recordPayments`. |
| `useAssetsData(hospitalId, appUser)` | Department/hospital-scoped enriched `assets`; lookups (`catalogs`, `departments`, `locations`, `vendors`, `customFields`, `indentOptions` = `PO_UPLOADED` indents with PO); `registerAsset`, `bulkRegister`, `verifyAsset`, `softDeleteAsset`. |

All hooks use the same pattern: `requestRef` to discard stale responses, `loading` / `error` / `refresh`, and reload after every mutation.

### 11.5 Procurement workflow details

1. **Raise indent** (`DEPT_HOD`, `DEPT_USER` only). Department comes from the profile, `requested_by` from `appUser.user_id`.
   - `DEPT_USER` → `PENDING_HOD`
   - `DEPT_HOD` → `PENDING_PRINCIPAL` and `hod_approved_by/at` are set at insert
   - `indent_no` is generated as `IND-YYYY-NNNN` and retried on a duplicate-key race.
   - Supporting PDF path is stored in `supporting_doc_url`; only the **path** is stored, never a signed URL.
2. **Review and approval.** `DEPT_HOD` uses **Forward** for own-department `PENDING_HOD` → `PENDING_PRINCIPAL` (Forwarded by HOD). The existing `hod_approved_by` and `hod_approved_at` record forwarding. The Principal (`HOSPITAL_ADMIN`) uses **Approve** for `PENDING_PRINCIPAL` → `APPROVED_FOR_PURCHASE`. Reject requires `rejection_remarks` (≥5 chars) and sets `REJECTED`.
3. **PO upload** (`PURCHASE_DEPT`, `SUPER_ADMIN`). Required: indent, vendor, unique `po_number`, `po_date`, `total_amount`, signed PDF. Inserts `purchase_orders`, then updates the indent to `PO_UPLOADED`. If the status update fails after the insert, the hook surfaces a specific partial-success error.
4. **Payments** (`ACCOUNTS_ADMIN`, `SUPER_ADMIN`). One modal can submit multiple `asset_payments` rows (Advance / Delivery / Final Settlement); status is per milestone (`PENDING` / `PARTIALLY_PAID` / `FULLY_PAID`). Asset is optional and filtered by `assets.po_id`.

### 11.6 Asset registry details

- **Register** (`BME_STAFF`, `BME_ENGINEER`): optional link to a `PO_UPLOADED` indent (prefills catalogue/department and stores `indent_id`/`po_id`), catalogue, vendor, custodian department, location, serial, cost, installation date, risk, calibration cycle (6/12), warranty/AMC/CMC/insurance dates and all `custom_field_definitions` (values converted into `custom_attributes` JSONB).
- **Permanent code:** `<dept_code><7-digit sequence>` generated by scanning existing codes; retried up to 3 times on a unique violation. Never editable in the UI.
- **QR payload** uses `BMAMMS|<hospital code>|<asset code>`. Preserve existing stickers.
- **PM schedules:** the client never inserts `pm_schedules`. `pm_frequency_per_month` is set explicitly from risk (`HIGH` 4, `MEDIUM` 2, `LOW` 1) and the `trg_assets_generate_pm` trigger creates the schedule rows.
- **Indent fulfilment:** after a successful register, the hook counts non-deleted `assets` with that `indent_id`; when `count >= equipment_indents.quantity`, it updates the indent to `FULFILLED`. Direct stock-in (no indent) never changes indent status.
- **Verify:** `BME_ENGINEER` only → `is_verified = true`, `verified_by = appUser.user_id`.
- **Soft-delete gate:** `BME_ENGINEER` may soft-delete **unverified** assets; `SUPER_ADMIN` may soft-delete **verified** assets. Always `UPDATE ... is_deleted = true` — never DELETE.
- **Bulk import** (`BME_STAFF`, `BME_ENGINEER`): downloadable `.xlsx` template with headers `Catalog`, `Department Code`, `Serial Number`, `Risk Level`, `Installation Date`, `Purchase Cost`, `Vendor`, `Location`. The parser matches catalogue by UUID/name/model, department by `dept_code`, validates risk/date/cost/duplicate serials and optional vendor/location; valid rows are previewed and batch-inserted with generated codes. Invalid rows are skipped and listed with row numbers.
- **Department scoping in the register:** `DEPT_HOD`, `DEPT_USER`, `TECHNICIAN` filter by `current_department_id`; all other roles are hospital-wide. `SUPER_ADMIN` verification is not offered (BME_ENGINEER owns verification).

### 11.7 Storage paths used in Stage 3

```
bmamms-documents/{hospital_id}/indents/{timestamp}-{file}
bmamms-documents/{hospital_id}/purchase_orders/{timestamp}-{file}
```

Both forms satisfy `bmamms_documents_insert` because the first path segment is the hospital UUID. The bucket is private; every open/download goes through `createSignedUrl`. Stage 4 certificate/condemnation uploads must use the same helper and folder shape.

### 11.8 Verification

```bash
npm run typecheck   # tsc -b --noEmit — clean
npm run build       # tsc -b && vite build — clean, dist/ emitted
```

Build note: SheetJS (`xlsx`) and Supabase are in the main chunk, so Vite warns about a >500 kB bundle. This is a size warning, not a build error; Stage 5 can code-split the importer/reporting routes if needed.

**RLS write smoke test (run once, inside a rolled-back transaction).** Every Stage-3 write path was exercised against the live project with `set local role authenticated` and a real `request.jwt.claims` subject:

1. `assets` INSERT as `BME_STAFF` → PM trigger generated ≥3 `pm_schedules` rows; audit trigger wrote exactly one `CREATE` row.
2. `assets` UPDATE (verify) as `BME_ENGINEER` → `is_verified` / `verified_by` persisted.
3. `equipment_indents` INSERT as `DEPT_HOD` → `PENDING_PRINCIPAL` with HOD stamp.
4. Indent UPDATE as `HOSPITAL_ADMIN` → `APPROVED_FOR_PURCHASE` + `APPROVE` audit row.
5. `purchase_orders` INSERT as `PURCHASE_DEPT` + indent UPDATE to `PO_UPLOADED`.
6. `asset_payments` INSERT (two milestones, one with `asset_id`, one without) as `ACCOUNTS_ADMIN`.
7. `DELETE FROM assets` as `SUPER_ADMIN` → still blocked (`restrict_violation` / `insufficient_privilege`).

The transaction was rolled back and verified empty afterwards (`ZZZ0099999`, `IND-2026-9001`, `PO-2026-9001`, `UTR-SMOKE%` all 0 rows), so the seed data is unchanged. Repeat this pattern for Stage 4 modules instead of writing test rows to the live tables.

---

## 12. Stage 4 Modules Built

**Status:** complete. Like Stage 3 this is a pure frontend layer — **no migration was written**. Every module maps onto the Stage-1 tables, the existing triggers (`trg_spare_transactions_apply`, `trg_assets_generate_pm`, audit triggers) and the `bmamms-documents` bucket. `/reports` and `/settings` are no longer stubs — they were subsequently built in Stage 5 (§13).

### 12.1 Routes, role access and navigation changes

| Path | Page | Notes |
|---|---|---|
| `/pm` | `src/pages/pm/PmPage.tsx` | Queue tabs: All open, Due, Upcoming, Overdue, Completed, Escalated. |
| `/tickets` | `src/pages/tickets/TicketsPage.tsx` | Register + create/detail modals; reads `?new=1` and `?ticket=<id>`. |
| `/calibration` | `src/pages/calibration/CalibrationPage.tsx` | Summary tiles + Completed/Scheduled/Due/Overdue buckets. |
| `/spares` | `src/pages/spares/SparesPage.tsx` | Stock master with reorder highlighting + append-only ledger. |
| `/transfers` | `src/pages/transfers/TransfersPage.tsx` | Tabs: asset transfers and decommissioning/disposal. |
| `/utilization` | `src/pages/utilization/UtilizationPage.tsx` | Shift log table and usage metric selector. |

`ROLE_MATRIX` changes:

- `BME_STAFF` gained `transfers` and `utilization` (now: dashboard, assets, transfers, pm, tickets, calibration, spares, utilization).
- `CREATE_SERVICE_CALL_ROLES` is `SUPER_ADMIN, HOSPITAL_ADMIN, BME_ENGINEER, BME_STAFF, DEPT_HOD, DEPT_USER`. `TECHNICIAN` does not see the `New service call` button (currently rendered in the `Dashboard` page header, not the `Topbar`) or the `/tickets` create action — both read this constant — and can view all hospital calls.
- `TECHNICIAN` works across departments from BME, including asset reads, PM (all assignments), calibration, tickets and utilization. Only `BME_STAFF` retains the assigned-or-unassigned PM filter. Only `BME_STAFF` and `BME_ENGINEER` may register or bulk import assets.

Write permissions inside the pages (UI gates on top of hospital-wide RLS):

| Action | Roles |
|---|---|
| Assign PM schedule | `BME_ENGINEER`, `HOSPITAL_ADMIN`, `SUPER_ADMIN` |
| Complete PM / record calibration | `BME_STAFF`, `BME_ENGINEER` |
| Assign/resolve service call, vendor notes | `BME_STAFF`, `BME_ENGINEER` (+ admins for assign/note) |
| Close service call | `BME_ENGINEER` only |
| Issue spare from a ticket | `BME_STAFF`, `BME_ENGINEER`, `TECHNICIAN`, `SUPER_ADMIN` |
| Gate pass raise/return | `BME_STAFF`, `BME_ENGINEER`, `HOSPITAL_ADMIN`, `SUPER_ADMIN` |
| Add spare / stock receipt / adjustment | `BME_ENGINEER`, `BME_STAFF`, `TECHNICIAN`, `SUPER_ADMIN`; `PURCHASE_DEPT` is read-only |
| Initiate transfer | `BME_ENGINEER`, `BME_STAFF` |
| Acknowledge handover / confirm receipt | `DEPT_HOD` of the outgoing / receiving department (BME_ENGINEER and SUPER_ADMIN may also complete receipt) |
| Initiate condemnation | `BME_ENGINEER` |
| Approve condemnation / log disposal | `HOSPITAL_ADMIN`, `SUPER_ADMIN` |
| Log shift utilisation | `TECHNICIAN`, `BME_STAFF`, `BME_ENGINEER` |

### 12.2 New shared libraries

| File | Contract |
|---|---|
| `src/lib/docNumbers.ts` | `nextTicketNumber(hospitalId)` gives `BT-YYYY-NNNN`; `nextGatePassNumber(hospitalId)` gives `GP-YYYY-NNNN`. Scans the highest existing number for the year; callers retry on `23505`. |
| `src/lib/tickets.ts` | `createBreakdownTicket({hospitalId, asset, reportedBy, priority, faultDescription, assetStatus?, departmentId?})` — the single shared flow used by the service-call modal **and** PM fault escalation. Generates the number with retry, inserts `breakdown_tickets` (status `OPEN`, `department_id` from the asset), then sets `assets.operational_status`. |
| `src/lib/storage.ts` | `UploadFolder` extended with `pm_reports`, `calibrations`, `condemnations`, `gate_passes`. Uploads still write `{hospital_id}/{folder}/{timestamp}-{name}` and open via signed URLs. |
| `src/lib/display.ts` | Added label/tone maps: `PM_SCHEDULE_*`, `TICKET_PRIORITY_*`, `TICKET_STATUS_*`, `GATE_PASS_PURPOSE_LABELS`, `GATE_PASS_STATUS_*`, `CALIBRATION_*`, `TRANSFER_*`, `DECOMMISSION_*`, `SPARE_TXN_*`, `SHIFT_LABELS`. |
| `src/lib/errors.ts` | Duplicate-key copy for `ticket_no`, `gate_pass_no`, `spare_code` and `(asset_id, log_date, shift_name)`. |

### 12.3 New UI primitives

| File | Contract |
|---|---|
| `src/components/ui/SummaryTile.tsx` | Compact KPI tile (`label`, `value`, `hint`, `tone: clinical \| warning \| danger \| success \| neutral`) used by all six pages. |
| `src/pages/pm/CompletePmModal.tsx` | Date, pass/fail checklist (6 items), optional report upload, remarks, fault toggle. |
| `src/pages/tickets/CreateServiceCallModal.tsx` | Asset + priority + fault description; delegates insertion to `createBreakdownTicket`. |
| `src/pages/tickets/TicketDetailModal.tsx` | Overview / Spares / Gate passes tabs with assignment, vendor notes, resolution, closing, spare issue and gate-pass actions. |
| `src/pages/calibration/RecordCalibrationModal.tsx` | Asset selection with auto `next_due_date` from `calibration_cycle_months`, CALIBRATION_LAB vendor, certificate no + PDF. |
| `src/pages/spares/SpareModals.tsx` | `AddSpareModal` (always zero opening stock) and `StockMovementModal` (receipt vs signed adjustment). |
| `src/pages/transfers/InitiateTransferModal.tsx` | Asset selection with receiving department/location, effective date, reason. |
| `src/pages/transfers/DecommissionModals.tsx` | `InitiateDecommissionModal` (reason + optional condemnation doc) and `DisposeModal` (method, date, salvage value). |
| `src/pages/utilization/LogShiftModal.tsx` | Date, shift (default `MORNING`), operating hours, cases/scans and the mandatory "no patient identifiers" checkbox. |

### 12.4 Data hooks

| Hook | Returns / actions |
|---|---|
| `usePmData(hospitalId, appUser)` | `schedules` (asset/catalog/department/assignee enriched), `pmLogs`, `assets`, `users`, `departments`; `assignSchedule(scheduleId, userId)`, `completePm(input)` returns the linked ticket id or `null`. |
| `useTicketsData(hospitalId, appUser)` | `tickets` (+`outward_gate_passes`), `gatePasses`, `spares`, `spareTransactions`, `assets`, `catalogs`, `departments`, `vendors`, `users`; `createTicket`, `assignTicket`, `addVendorNote`, `resolveTicket`, `closeTicket`, `issueSpare`, `createGatePass`, `returnGatePass`. |
| `useCalibrationData(hospitalId, appUser)` | `records` (asset/catalog/department/agency/logger enriched), `assets`, `catalogs`, `vendors`, `agencies` (= vendors where `vendor_type = CALIBRATION_LAB`); `recordCalibration`. Exports `calibrationStatusForDate(nextDueDate)`. |
| `useSparesData(hospitalId, appUser)` | `spares`, `transactions` (spare/actor enriched), `catalogs`; `addSpare`, `recordStockIn`, `recordAdjustment`. |
| `useTransfersData(hospitalId, appUser)` | `transfers`, `decommissions`, `assets`, `catalogs`, `departments`, `locations`; `initiateTransfer`, `acknowledgeHandover`, `completeTransfer`, `initiateDecommission`, `approveDecommission`, `disposeAsset`. |
| `useUtilizationData(hospitalId, appUser)` | `logs` (asset/catalog/department/logger enriched), `assets`, `catalogs`, `departments`; `logShift`. |

All follow the Stage-3 pattern: `requestRef` stale-response guard, `loading`/`error`/`refresh`, reload after each mutation.

### 12.5 PM workflow details (`/pm`)

- Schedule rows are **never inserted**; they come from `trg_assets_generate_pm`.
- UI buckets are derived from `scheduled_date` (DB status stays `SCHEDULED` / `OVERDUE` / `COMPLETED` / `ESCALATED_TO_BREAKDOWN`): `OVERDUE` (past today), `DUE` (within 7 days), `UPCOMING` (more than 7 days), `COMPLETED`, `ESCALATED_TO_BREAKDOWN`. "All open" = Due + Upcoming + Overdue.
- Scope: `DEPT_HOD` = schedules for assets in their department; `BME_STAFF`/`TECHNICIAN` = assigned to them **or unassigned**; everyone else hospital-wide.
- **Complete PM** inserts `pm_logs` with `checklist_summary = { items:[{label,passed}], report_path, completed_on }`, `performed_at` and the optional `pm_reports/` path, then sets the schedule to `COMPLETED`.
- **Fault detected** instead creates a `HIGH` priority OPEN ticket through `createBreakdownTicket` (asset becomes `UNDER_MAINTENANCE`), stores `generated_ticket_id`, and sets the schedule to `ESCALATED_TO_BREAKDOWN`.

### 12.6 Service call workflow details (`/tickets`)

- `?new=1` opens the create modal (only for `CREATE_SERVICE_CALL_ROLES`); `?ticket=<id>` opens the detail modal. Closing a modal removes the query param with `replace: true`.
- Scope: `DEPT_HOD`/`DEPT_USER` see their department; all other authorized roles, including `TECHNICIAN`, see hospital-wide calls and gate passes.
- **Vendor notes** are appended as `[ISO-timestamp] note` lines in `vendor_communication_notes` (no separate notes table).
- **Resolve** requires at least 5 characters of notes, writes `RESOLVED`, `resolution_notes`, `downtime_hours`, `resolved_at`. The asset stays `UNDER_MAINTENANCE`.
- **Close** (`BME_ENGINEER`) is blocked while any `OUTWARD` gate pass exists for the ticket; on success it writes `CLOSED`, `closed_by`, `closed_at` and restores the asset to `ACTIVE`.
- **Gate pass outward** (`gate_passes`, `vendor_id` required): sets the asset to `EXTERNAL_SERVICE` and moves the ticket to `EXTERNAL_SERVICE` unless it is already resolved/closed.
- **Gate pass return**: writes `RETURNED` + `inward_date`; the asset becomes `ACTIVE` if the ticket is resolved/closed, otherwise `UNDER_MAINTENANCE`.
- **Issue spare** inserts a `spare_transactions` row of type `ISSUED_TO_TICKET`; "insufficient stock" comes from the trigger and is surfaced as a validation message.

### 12.7 Calibration details (`/calibration`)

- The database enum only accepts `VALID` / `DUE_SOON` / `OVERDUE`; the page derives its four UI buckets from `next_due_date` (past today = Overdue, within 30 days = Due, beyond = Scheduled, while "Completed" is the full certificate history).
- The saved row status is computed at insert time by `calibrationStatusForDate(next_due_date)`; the UI recomputes buckets on every render so ageing certificates move to Due/Overdue without a write.
- `next_due_date` = `calibrated_date` + `assets.calibration_cycle_months` (defaults to 12 when null). The certificate is uploaded to `calibrations/` and opened through `DocumentLink`.

### 12.8 Spares details (`/spares`)

- `spares_inventory.current_stock` is **never** written by the client. `addSpare` inserts the SKU with `current_stock: 0`; receipts and adjustments insert `spare_transactions` (`STOCK_IN` / `ADJUSTMENT`) and the trigger applies them, blocks negative stock and raises the role-targeted low-stock alert.
- Rows with `current_stock = 0` render rose, rows at/below `reorder_level` render amber; the header badge lists every low SKU.
- `PURCHASE_DEPT` gets a read-only master + ledger (no Add/Stock In/Adjust buttons) for reordering.
- Adjustments require a signed non-zero quantity plus remarks; the modal pre-checks the resulting balance so the trigger error is rarely the first signal.

### 12.9 Transfers & condemnation details (`/transfers`)

- **Transfer:** `initiateTransfer` snapshots the asset's current department/location into the `from_` columns and creates `PENDING_HANDOVER`. The receiving department must differ from the current one.
- `acknowledgeHandover` (outgoing `DEPT_HOD`) stamps `from_hod_ack_by/at` and moves to `PENDING_RECEIPT`; `completeTransfer` (receiving `DEPT_HOD`, or `BME_ENGINEER`/`SUPER_ADMIN`) stamps `to_hod_ack_by/at`, sets `COMPLETED` and updates **only** `assets.current_department_id` and `current_location_id`. `permanent_asset_code` is never touched.
- `DEPT_HOD` sees transfers where their department is either side; admins and BME see all.
- **Condemnation:** `initiateDecommission` writes `reason = "<permanent_asset_code> — <remarks>"` with `PENDING_APPROVAL` and an optional `condemnations/` document. Approval writes `CONDEMNED` + `approved_by/at` and sets the asset to `CONDEMNED`. Disposal writes `DISPOSED`, `disposal_method`, `disposal_date`, `scrap_value` and sets the asset to `DISPOSED`. Assets are never deleted.

### 12.10 Utilisation details (`/utilization`)

- One row per `(asset_id, log_date, shift_name)`; duplicates are rejected by the unique index and mapped to a friendly message.
- `department_id` comes from the asset's current custodian department at log time, not the logger's profile.
- Only `DEPT_HOD` and `DEPT_USER` are department-scoped. Technicians can select non-disposed assets across the hospital.
- Choose **Operating hours** (0.01 to 24) or **Cases / scans** (positive integer). Unused hours are null and unused cases are zero because the count is non-nullable. No patient identifiers are collected. RPT-11 averages only shifts with recorded hours.

### 12.11 Storage paths used in Stage 4

```
bmamms-documents/{hospital_id}/pm_reports/{timestamp}-{file}
bmamms-documents/{hospital_id}/calibrations/{timestamp}-{file}
bmamms-documents/{hospital_id}/condemnations/{timestamp}-{file}
bmamms-documents/{hospital_id}/gate_passes/{timestamp}-{file}
```

All satisfy `bmamms_documents_insert` because the first segment is the hospital UUID. Stage 4 uploads PM reports, calibration certificates and condemnation documents; the `gate_passes` folder is reserved for Stage-5 gate-pass attachments (the Stage 4 gate pass form stores dates/vendor only).

### 12.12 Verification

```bash
npm run typecheck   # tsc -b --noEmit - clean
npm run build       # tsc -b && vite build - clean, dist/ emitted
```

Build note: `xlsx`, Supabase and every Stage-4 page were in the single main chunk (~1.3 MB raw / ~380 kB gzip) after Stage 4, so Vite warned about the 500 kB threshold. It is a size warning, not an error; Stage 5 grew the chunk further — see §13.7 for the current figure and the suggested `React.lazy` split.

What must not be rebuilt: these six pages, their hooks and `createBreakdownTicket`. Reporting queries the same tables read-only.

---

## 13. Stage 5 Modules Built

**Status:** complete. Stage 5 is a reporting and governance layer over the Stage-1 schema. It adds **one** migration (`005_custom_field_boolean.sql`) and no new tables, buckets or triggers. `/reports` is strictly read-only; `/settings` writes only hospital metadata, departments, locations, custom-field definitions and `users` role/department fields.

### 13.1 Migration 005 — boolean custom fields

```sql
ALTER TYPE public.custom_field_type ADD VALUE IF NOT EXISTS 'BOOLEAN';
```

- Applied through MCP as version `20261210213234` (`005_custom_field_boolean`). Enum order is now `TEXT, NUMBER, DATE, DROPDOWN, BOOLEAN`.
- `src/types/database.ts` was regenerated with `generate_typescript_types`; do not hand-edit it.
- `assets.custom_attributes` stores **real JSON booleans** (`true` / `false`) for these fields. `RegisterAssetModal` renders a checkbox, `AssetDetailModal` renders `Yes` / `No`, and Settings manages the definition lifecycle. Legacy string booleans are still rendered tolerantly.

### 13.2 Routes and role access

| Path | Page | Notes |
|---|---|---|
| `/reports` | `src/pages/reports/ReportsPage.tsx` | 13 reports (RPT-01 … RPT-13), selected with `?report=RPT-0x`; CSV / Excel / PDF export. |
| `/settings` | `src/pages/settings/SettingsPage.tsx` | Tabs `structure`, `fields`, `users`, `audit`; selected with `?tab=…`. |

- `/reports` is visible to `SUPER_ADMIN`, `HOSPITAL_ADMIN`, `BME_ENGINEER`, `DEPT_HOD`, `PURCHASE_DEPT`, `ACCOUNTS_ADMIN`.
- `/settings` allows both admins and `BME_ENGINEER`. Engineers see only read-only Audit Logs. Missing or unauthorized tabs redirect to `?tab=audit` with history replacement. Tab permissions are enforced in the UI over hospital-wide RLS.
- `NavItem.stage` and every `Stage N` badge/roadmap label were removed; `src/pages/StubPage.tsx` was deleted and `App.tsx` now declares all twelve routes explicitly.

### 13.3 Report library (RPT-01 … RPT-13)

| Code | Report | Primary tables |
|---|---|---|
| RPT-01 | Asset Register & Valuation | `assets`, `master_equipment_catalog`, `departments` |
| RPT-02 | Asset Risk & PM Coverage | `assets` |
| RPT-03 | Indent Pipeline & Approval Age | `equipment_indents` |
| RPT-04 | PO Spend & Payment Milestones | `purchase_orders`, `asset_payments`, `equipment_indents` |
| RPT-05 | Warranty, AMC & Insurance Expiry | `assets` |
| RPT-06 | Preventive Maintenance Compliance | `pm_schedules`, `pm_logs` |
| RPT-07 | Breakdown Volume & Downtime | `breakdown_tickets`, `assets`, `users` |
| RPT-08 | Calibration Compliance | `calibration_records`, `vendors_agencies` |
| RPT-09 | Spares Stock & Reorder Exposure | `spares_inventory`, `spare_transactions` |
| RPT-10 | Transfers & Condemnation | `asset_transfers`, `decommissioning_records` |
| RPT-11 | Equipment Utilisation | `daily_utilization_logs` |
| RPT-12 | Gate Pass & External Movement | `gate_passes` |
| RPT-13 | Audit Trail & Data Governance | `audit_logs`, `assets` |

**Data flow.** `useReportsData(hospitalId, appUser)` loads every operational table once, builds `catalog/department/vendor/user/asset` maps and a department-scoped subset, then each `ReportDefinition.build(data)` returns `{ kpis, chart, columns, rows, note }` synchronously. Switching reports never re-queries Supabase; the refresh button reloads the whole dataset.

- Scope: `DEPT_HOD` is filtered to their department (assets, indents, POs/payments, tickets, transfers, utilisation, gate passes, calibrations, PM, decommissions); the other reporting roles are hospital-wide. RPT-13 uses paginated reads across the authorized scope.
- Charts use Recharts (`bar`, `stackedBar`, `line`, `area`, `pie`) in `ReportChart.tsx`.
- Detail tables and exports share the same `columns` / `rows`; long tables are not truncated except RPT-13 (first 100 events on screen — the audit diff viewer lives in Settings).

### 13.4 Exports (`src/lib/exports.ts`)

| Function | Behaviour |
|---|---|
| `exportReportCsv(meta)` | UTF-8 BOM CSV: report header, KPI block, the detail table and the report note. |
| `exportReportXlsx(meta)` | SheetJS workbook: `Report` sheet (meta + KPIs + table) plus a `Chart data` sheet when a chart exists. |
| `exportReportPdf(meta)` | Landscape A4 jsPDF: branded banner, KPI strip (max 4), optional chart rasterised to PNG, paginated table with repeated headers, footer page numbers. |

- Filename base: `RPT-0x_<slug>_<YYYY-MM-DD>`.
- PDF chart capture clones the rendered Recharts `<svg>`, serialises it, draws it to a canvas at 2× and embeds the PNG. A capture failure never blocks the table (`catch` in `ReportsPage`).
- Exports are client-side only; no storage upload and no database write.

### 13.5 Settings — structure, custom fields, users

For admins, `useSettingsData(hospitalId)` loads the hospital, departments, locations, users, custom-field definitions and a minimal asset projection, with the standard `requestRef` / `loading` / `error` / `refresh` pattern.

| Tab | Component | Actions |
|---|---|---|
| Structure | `StructureTab.tsx` | `SUPER_ADMIN` writes, `HOSPITAL_ADMIN` reads only. Edit hospital name/address/city/state (code immutable); create/edit/soft-delete departments (code, name, HOD); create/edit/soft-delete buildings/locations. Department delete is blocked while it still owns assets. |
| Custom fields | `CustomFieldsTab.tsx` | `SUPER_ADMIN` writes, `HOSPITAL_ADMIN` reads only. Create/edit/soft-delete `custom_field_definitions`; supports `TEXT`, `NUMBER`, `DATE`, `DROPDOWN` and `BOOLEAN`; shows usage counts read from `assets.custom_attributes`. Field keys are immutable. |
| Users & roles | `UsersTab.tsx` | Both admins edit `full_name`, `designation`, `mobile`, `role`, `department_id`, `is_active`. Login linkage and email are read-only (Supabase Auth owns it). |
| Audit logs | `AuditLogsTab.tsx` | Read-only for both admins and `BME_ENGINEER`. Paginated (25/page) `audit_logs` read with entity/action/date filters, joined actor names and the JSON diff viewer. The engineer view skips the admin data loader. |

- No hard deletes: department/location/field removal is `UPDATE ... SET is_deleted = true`. Users are deactivated (`is_active = false`), never deleted.
- Migration 006 enforces immutable hospital codes. RLS resolves the home hospital UUID from the active profile.
- Changing a department code changes only future asset-code prefixes; existing `permanent_asset_code` values are immutable.
- Auth identities are provisioned outside this UI; role changes take effect on the next profile load.

### 13.6 Audit diff viewer

`src/lib/audit.ts` normalises `old_values` / `new_values` (`Json`) into flat records, unions the keys and flags changed fields with a stable JSON comparison.

`src/pages/settings/AuditDiff.tsx` (`AuditLogDetail`) shows changed fields first (before/after side by side), a collapsible list of unchanged fields, and the raw `old_values` / `new_values` JSON. `audit_logs` remains append-only and read-only from the client — the UI never writes audit rows.

### 13.7 Verification

```bash
npm run typecheck   # tsc -b --noEmit - clean
npm run build       # tsc -b && vite build - clean, dist/ emitted
```

Build note: the single main chunk is now ~2.3 MB raw / ~670 kB gzip (Recharts, jsPDF, SheetJS and every page), so Vite still warns about the 500 kB threshold. It is a size warning, not an error. The obvious next optimisation is `React.lazy` code-splitting for `/reports`, `/settings` and `BulkImportModal`.

Live-data safety: Stage 5 introduced no write path into reporting tables. If you extend Settings, keep the same guards — soft-delete only, never touch `assets.permanent_asset_code`, `spares_inventory.current_stock` or `audit_logs`, and reuse `uploadHospitalDocument` for any future file field.

---

## 14. Post-Stage-5 UI & Reliability Updates

**Status:** implemented on disk (commits after Stage 5); UI/reliability polish only — no database migration, no new tables, no changes to routes or RLS.

### 14.1 Frosted-glass top-nav dropdowns

- `Topbar.tsx` renders `NAV_SECTIONS` from `src/config/navigation.ts`: `Overview` is a direct link to `/dashboard`; `Assets`, `Maintenance`, `Procurement`, `Inventory` and `Reports` are dropdown sections whose items are filtered with `canAccessNav(role, key)`; a section with no accessible item is hidden entirely.
- Dropdown panel, search popover, account menu and `NotificationBell` popover share `.nav-glass` (`src/index.css`): translucent `#FAFAF8/72`, `backdrop-blur-xl`, `backdrop-saturate-150`, white ring and soft shadow. The sliding panel uses `.nav-glide` (animated transform/width/height with reduced-motion fallback) and is measured with `ResizeObserver`; the sticky `header` and panel ancestors intentionally carry no backdrop filter so the glass blur applies only to the floating panels.
- Supports hover-open with 140 ms close delay, click/Enter toggle, ArrowDown into first item, Escape closes and restores focus to the trigger, outside-pointer dismissal, route-change dismissal and a separate mobile menu. An animated underline indicator follows the active/hovered section.
- Dashboard popovers use the related `.overview-glass` / `.overview-card` / `.overview-link` utilities; `dashboard-panel-enter` fades/slides tab content in (disabled under `prefers-reduced-motion`).
- Topbar global search is a disabled placeholder ("Global search arrives in a later release").

### 14.2 Tabbed Overview Dashboard

- `src/pages/Dashboard.tsx` replaces the old single-scroll dashboard with a header, role-filtered clickable `DashboardKpiStrip`, `DashboardTabs`, and a single active tab panel. The six tabs (in order) are: **`Priorities`**, **`Asset health`**, **`Utilization`**, **`Service & PM`**, **`Procurement`**, **`Stock & transfers`**.
- Tab visibility comes from `canAccess(navKey)` (e.g. `Priorities` needs tickets or procurement or PM; `Asset health` needs assets; etc.); hidden tabs are removed from the tablist and the component falls back to the first visible tab. `DashboardTabs.tsx` implements `role="tablist"` with roving `tabIndex`, ArrowLeft/Right/Home/End keyboard navigation and ARIA controls.
- Header actions: refresh button (refreshes both stats and overview) and the `New service call` link (`/tickets?new=1`), gated by `CREATE_SERVICE_CALL_ROLES` (see §10.2).
- Data is read-only via `useDashboardStats` (KPI counts) and `useDashboardOverview` (two-wave module snapshot, see §10.5); no client writes occur on the dashboard.
- Tab contents: `Priorities` = `NeedsAttention` (top 3 open calls + pending indents, full list in a modal) + `MaintenanceCard` donut; `Asset health` = `AssetsWidget`; `Utilization` = `UtilizationWidget`; `Service & PM` = `MaintenanceWidget` + `TicketsWidget`; `Procurement` = `ProcurementWidget` (PO value masked as "Restricted" unless `ACCOUNTS_ADMIN`/`SUPER_ADMIN`); `Stock & transfers` = `SparesWidget` + `TransfersWidget`.

### 14.3 `Asset health` layout

- `src/pages/dashboard/EquipmentWidgets.tsx` + `buildAssetHealthModel()` in `dashboardModel.ts`:
  - **Two-column breakdown** on desktop (`lg:grid-cols-12`): left `AssetRegistryCard` (`lg:col-span-5`) shows the interactive asset-registry donut (Active / Inactive / High risk / Verified) with hover/focus/click tooltip breakdowns; right `AssetBreakdownCard` (`lg:col-span-7`) shows the "By department" breakdown (falls back to "By location" when there is only one department; top 6 groups plus an "Other" row, active-of-total bars) and below it a two-column **Operational status** (all five statuses) and **Risk tier** (High/Medium/Low/Unassigned) list.
  - **Bottom verification/contract strip:** `AssetReadinessStrip` is a 4-column full-width strip below the grid: **Pending verification** (linked to `/assets`), **Warranty expiring**, **AMC / CMC expiring** and **Insurance expiring**, each counting expired + within-next-30-days records using local date keys.
- Other dashboard widgets are composed from `EquipmentWidgets.tsx` (`AssetsWidget`, `MaintenanceWidget`), `DashboardWidgets.tsx` (`TicketsWidget`, `ProcurementWidget`, `SparesWidget`, `TransfersWidget`) and `DashboardWidgets.tsx`'s re-exports (`UtilizationWidget`, `AssetsWidget`, `MaintenanceWidget`). `MaintenanceWidget` renders the PM buckets, escalation count and calibration summary on the `Service & PM` tab.

### 14.4 Canonical display glossary (`src/lib/display.ts`)

- Single source of enum labels and badge tones for the whole app: `ROLE_LABELS`/`ROLE_TONES`, `RISK_*`, `STATUS_TONES`/`OPERATIONAL_LABELS`, `INDENT_*`, `PAYMENT_*`, `AMC_*`, `VENDOR_TYPE_LABELS`, `FUNDING_LABELS`, `PM_SCHEDULE_*`, `TICKET_PRIORITY_*`, `TICKET_STATUS_*`, `GATE_PASS_PURPOSE_LABELS`, `GATE_PASS_STATUS_*`, `CALIBRATION_*`, `TRANSFER_*`, `DECOMMISSION_*`, `SPARE_TXN_*`, `SHIFT_LABELS`, `CUSTOM_FIELD_TYPE_LABELS`/`_TONES` (including `BOOLEAN` = "Yes / No").
- `labelOrHumanize(value)` maps a DB token to its glossary label (falling back to `humanizeEnum`); `displayMessage(message)` translates enum/column tokens and human-readable labels inside error/system messages without changing stored text. `ROLE_LABELS` is re-exported from `navigation.ts` and used by `NotificationBell`, `Topbar`, auth errors and widgets. Reuse these helpers instead of adding per-page label maps.

### 14.5 IST / local-time date windowing

- Date-window comparisons use the browser's local calendar date rather than UTC `toISOString().slice(0, 10)`: `todayIso()`, `addMonthsIso()` and `expiryState()` in `src/lib/format.ts`; `localIsoInDays(30)` in `useDashboardStats`; `toLocalDateKey`, `parseLocalDateKey` and `addDaysToDateKey` in `src/pages/dashboard/dashboardModel.ts`.
- `UtilizationWidget.tsx` has `useLocalToday()`, which re-evaluates at local midnight; 7-day and 14-day utilization windows are anchored on today's local date and stay empty when no logs exist instead of reaching backward to older records. `"all"` shows all logged dates.
- This gives IST calendar behavior for users whose browser is set to IST, but the code does **not** hardcode `Asia/Kolkata` or an IST offset — it follows the device timezone. Formatting for display uses `toLocaleDateString`/`toLocaleString` (`en-GB` in some dashboard labels, device locale in `formatDate`/`formatDateTime`).

### 14.6 Stale-while-revalidate & tab-focus behaviour

- `src/hooks/useInitialLoad.ts` returns `loading = true` only until the first load for the current memoized loader settles; manual refresh or post-mutation reload calls keep the existing data mounted (no skeleton swap) while the new request is in flight, and errors remain owned by each hook's `error` state. Every data hook now uses this pattern.
- **Important:** there is no `window` `focus`/`visibilitychange` listener and no automatic data refetch on returning to a tab in the current codebase. Tab/visibility recovery affects auth only: Supabase replays `SIGNED_IN` on visibility recovery, and `AuthContext` (`applySession(..., reuseProfile = true)`) keeps the cached linked profile and unchanged user while accepting refreshed session tokens (see §10.3 item 5). Refreshing data after tab focus still requires the manual refresh button or a route/mutation reload.

### 14.7 Recharts focus-outline suppression CSS

- `src/index.css` suppresses the browser focus outline and tap highlight on Recharts internals (`recharts-wrapper`, `recharts-surface`, `recharts-pie-sector`, `recharts-sector` and SVG descendants) because Recharts makes SVG layers/sectors focusable on pointer click.
- Keyboard accessibility is preserved: `:focus-visible` on the wrapper or any focused descendant draws the clinical outline (`outline-2 outline-offset-2 outline-clinical-800`), alongside a global `:focus-visible` rule.
- The same stylesheet defines `.kpi-strip`, `.scrollbar-slim`/`.scrollbar-thin`, `.nav-glass`, `.nav-glide`, `.overview-card`, `.overview-link`, `.overview-glass`, `.dashboard-panel-enter` and reduced-motion overrides for transitions/animations.

## 15. Phase 2 operations and regression checks

### Hospital scope

- `HospitalScopeContext.tsx` wraps the protected shell. Use `useHospitalScope()` for the selected hospital and list. The inner `useAuth().hospitalId` is the workspace UUID or null in ALL. Use `appUser.user_id` for actor IDs. Filter reads, writes, lookups, document paths and number generators by workspace. The keyed provider discards stale data on switch.
- All roles land on /dashboard. Only SUPER_ADMIN starts in ALL. This allows the executive overview, reports and read-only global audit. Other operational routes redirect until a hospital is selected. Sign-out clears the selection. The other eight roles have no switcher.
- `ExecutiveOverview.tsx` and `useDirectorate.ts` aggregate per hospital. Count upcoming PM over 30 local dates, show overdue separately and use the latest calibration. Low use means one or two distinct logged dates in the last 30 days for active equipment. Missing logs are separate. Transfers remain intra-hospital.
- `HospitalModal.tsx` calls the invoker RPC `onboard_hospital` for atomic creation with optional BME. Only the central administrator manages hospitals, structure and fields. Hospital admins can edit local users and read structure, fields and audit. Engineers see only audit in Settings. Hospital status is metadata. Disable user profiles to revoke their access.
- Only BME_STAFF and BME_ENGINEER register and import assets. Engineers verify assets and archive unverified assets. Only the central administrator archives verified assets. New codes use GMCH02-CAR0000001 format outside GMCH-01. Utilization accepts nullable hours or cases with at least one positive value. Leave the unused measure null.
- Reports load in pages via `lib/paging.ts`. In ALL, the hospital filter changes the report scope independently of navigation. Combined reports include a Hospital column on screen and in CSV, XLSX and PDF. Compare counts and grouped totals with individual views.

### Second demo hospital

GMCH-02 is Govt. Medical College Hospital, Kozhikode, Kerala (`20000000-0000-4000-8000-000000000002`). Migration 006 seeds CAR, NEU, RAD and BME, four locations, nine catalog items, three vendors, nine assets and 48 generated PM schedules. User IDs use the prefix `62000000-0000-4000-8000-` with the number below padded to 12 digits. The original GMCH-01 administrator serves both hospitals.

| ID | Email | Name | Role | Dept |
|---|---|---|---|---|
| 21 | hospital.admin@gmch2.example.org | Dr. Devika Nambiar | HOSPITAL_ADMIN | BME |
| 22 | bme.engineer@gmch2.example.org | Faisal Basheer | BME_ENGINEER | BME |
| 23 | bme.staff@gmch2.example.org | Anjana Das | BME_STAFF | BME |
| 24 | car.hod@gmch2.example.org | Dr. Leena Joseph | DEPT_HOD | CAR |
| 25 | car.user@gmch2.example.org | Rishi Varghese | DEPT_USER | CAR |
| 26 | biomed.tech@gmch2.example.org | Sajith P K | TECHNICIAN | BME |
| 27 | purchase.officer@gmch2.example.org | Asha Mathew | PURCHASE_DEPT | BME |
| 28 | accounts.officer@gmch2.example.org | Vivek Raj | ACCOUNTS_ADMIN | BME |

### Verification

Run `supabase/tests/006_hospital_isolation.sql` as one transaction after 007 on the demo dataset. It impersonates seeded profiles and rolls back all changes, including the onboarding fixture. Check the central overview, both workspaces, combined reports and the technician login. Run `npm run typecheck`, `npm run build` and `git diff --check`.

## 16. Public portal and login (2027-01-01)

### Entry and shared layout

- `CursorAura` in `PortalLayout.tsx` adds a soft mouse glow across the public landing and login pages. Keep the native cursor and `pointer-events: none` on the overlay. Hide it for keyboard input, touch, reduced motion and forced colors.
- `src/App.tsx` nests both public routes under `src/components/layout/PortalLayout.tsx`. Wait for session restoration before rendering the public pages. Keep the protected shell, hospital scope and role checks in §§5 and 15 intact.
- `portal.css` styles the shared fixed glass header, section offsets and footer. The header is 6rem with larger navigation controls, or 3.5rem on narrow or short screens. Links collapse into Menu below 64rem. Derive scroll clearance from the header height and inset. Global smooth scrolling in `src/index.css` respects reduced motion.
- Use bundled Inter, warm stone surfaces and clinical teal. Keep public copy free of long dashes, decorative eyebrow labels and numbered prefixes. `src/components/ui/BrandLogo.tsx` uses `public/images/bmamms-logo.png` in the public layout, login slideshow and authenticated Topbar.
- Home returns to `/`. Login opens `/login`. Capabilities and Workflow target landing sections. Contact Us targets the current footer. About and Notifications open in-page dialogs. Header and footer Notifications share the same dialog with Close and Escape. It displays the package version and an empty state because there is no public announcement feed. Keep signed-in alerts private.

### Landing page

- Core capabilities uses a full-width matte-black background and light text. The shared preview stays light with a layered teal border. Keep the fixed navigation readable over this section and preserve the internal scroll area and keyboard focus indicators.
- `src/pages/Landing.tsx` rotates hero phrases every 4.4 seconds. `PortalVideo.tsx` plays muted inline footage while visible, pauses offscreen or in a hidden tab and uses posters for reduced motion or failed playback. The ward clip uses the original 1920×1080 framing. See `public/media/credits.txt` for the licensed ward and lobby sources.
- `PortalPreviews.tsx` and `previews.css` provide five interactive, local teaching demos. Start on Asset registry, then Maintenance, Service calls, Procurement and Hospital oversight. The progress ribbon advances every two seconds while visible. Hover over the sample or use keyboard focus to pause. Preserve manual selection, per-preview state, reset and reduced motion.
- The duplicate serial in the registry import example demonstrates validation. Keep Maintenance status and action columns aligned even when a completed check has no action. Align Service calls priority and status in the same way. On small screens the equipment name occupies its own row.
- Workflow covers approvals, purchase orders and payments, registration, maintenance and spares, reports and transfers, then decommissioning and disposal. All six stages and the collapsed view share one continuous lobby video. The hero, Workflow and previews have no visible pause buttons.
- At 80% visibility, Core capabilities slides in from the left and Workflow rises into focus with a typed description and temporary caret. Center the Workflow text block in its column with a common left edge. Each entrance resets only after a full viewport exit. Preserve stable layout and immediate text for screen readers and reduced motion.
- Use the opening frame of the current lobby video for its poster. Keep it behind the video while playback fades in to avoid a brightness jump.
- Replace the paired MP4 and JPG files in `public/media/` to change the footage and fallback posters. Home uses `ward` and Workflow uses `lobby`. Update `credits.txt` when changing sources.

### Login layout and checks

- Short desktop screens up to 49rem high use tighter sign-up padding and tab spacing to accommodate the extra name field and wrapped instructions. The desktop form column can scroll independently when its contents exceed the panel height.
- `src/pages/Login.tsx` keeps sign-in and sign-up in one form. Switching tabs or demo hospitals clears stale messages. Quick Role Login requires `VITE_ENABLE_DEMO_LOGIN=true`. The keyboard-accessible hospital picker uses GMCH-01 and GMCH-02 from `src/lib/demoAccounts.ts`. Keep complete role names visible.
- `src/pages/login.css` uses a 47% slideshow and 53% form split at widths of 48rem and above. Center the heading, tabs, fields, submit button and role grid together with a 30rem maximum on `.login-content > *`. Below 48rem the form stacks above the slides. The caption minimum is 4.5rem on desktop and 7rem on mobile. Content can increase its height.
- `LoginShowcase.tsx` and `usePortalMotion.ts` rotate three darkened photos every 6.5 seconds unless reduced motion or manual selection stops rotation. Keep the pointer cursor, left/right click zones, arrow keys and slide selectors. There is no separate pause button.
- `vite.config.ts` limits `optimizeDeps.entries` to `index.html` so Vite skips ignored QA snapshots such as `tmp/phase2-pg17/check.html`. Leave those snapshots and their ignore rules intact.
- For public UI changes, run `npm run typecheck`, `npm run build` and `git diff --check`. Check both routes at desktop, 1024×576 and mobile sizes. Exercise navigation, dialogs, keyboard focus, reduced motion, demo rotation and hover, all five previews, all six stages, both form tabs, slide controls and both hospital selections. Also check the login page with demo login disabled.
