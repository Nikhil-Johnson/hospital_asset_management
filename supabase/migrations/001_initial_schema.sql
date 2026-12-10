-- =============================================================================
-- BMAMMS (Biomedical Asset & Maintenance Management System)
-- Phase 1 / Stage 1 — Migration 001: Initial Schema
-- Target project: kyqhxivgcewsnzsklexi (public schema)
--
-- Contents:
--   21 enum types
--   23 tables (hospitals + 22 hospital-scoped tables)
--   updated_at triggers (22 mutable tables)
--   hard-delete guards (all 23 tables; audit_logs is fully immutable)
--   3 business triggers (spare ledger, PM generation, audit trail)
--   RLS on all 23 tables, scoped to the Phase-1 hospital
--   Private storage bucket bmamms-documents + storage policies
--
-- Conventions:
--   * Every table except hospitals carries hospital_id (Phase-2 readiness).
--   * Operational records are soft-deleted via is_deleted; hard DELETE is
--     blocked at trigger level. audit_logs / notifications_alerts /
--     spare_transactions are append-only and intentionally have no is_deleted.
--   * Auth model: public.users.auth_user_id -> auth.users.id.
--     Stage 1 RLS resolves the hospital by code (see app_current_hospital_id);
--     Stage 2 swaps that function body for an auth.uid() lookup.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. ENUMS (21)
-- -----------------------------------------------------------------------------
CREATE TYPE public.user_role AS ENUM (
  'SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BME_ENGINEER', 'BME_STAFF', 'DEPT_HOD',
  'DEPT_USER', 'TECHNICIAN', 'PURCHASE_DEPT', 'ACCOUNTS_ADMIN'
);
CREATE TYPE public.asset_category AS ENUM ('EQUIPMENT', 'FURNITURE');
CREATE TYPE public.risk_level AS ENUM ('HIGH', 'MEDIUM', 'LOW');
CREATE TYPE public.operational_status AS ENUM (
  'ACTIVE', 'UNDER_MAINTENANCE', 'EXTERNAL_SERVICE', 'CONDEMNED', 'DISPOSED'
);
CREATE TYPE public.amc_cmc_type AS ENUM ('NONE', 'WARRANTY', 'AMC', 'CMC');
CREATE TYPE public.vendor_type AS ENUM (
  'MANUFACTURER', 'SUPPLIER', 'AMC_SERVICE_AGENCY', 'CALIBRATION_LAB'
);
CREATE TYPE public.custom_field_type AS ENUM ('TEXT', 'NUMBER', 'DATE', 'DROPDOWN');
CREATE TYPE public.funding_category AS ENUM ('PLAN_FUND', 'CSR', 'DONATION', 'HOSPITAL_FUND');
CREATE TYPE public.indent_status AS ENUM (
  'PENDING_HOD', 'PENDING_PRINCIPAL', 'APPROVED_FOR_PURCHASE', 'REJECTED',
  'PO_UPLOADED', 'FULFILLED'
);
CREATE TYPE public.payment_status AS ENUM ('PENDING', 'PARTIALLY_PAID', 'FULLY_PAID');
CREATE TYPE public.pm_schedule_status AS ENUM (
  'SCHEDULED', 'OVERDUE', 'COMPLETED', 'ESCALATED_TO_BREAKDOWN'
);
CREATE TYPE public.ticket_priority AS ENUM ('CRITICAL', 'HIGH', 'NORMAL');
CREATE TYPE public.ticket_status AS ENUM (
  'OPEN', 'ASSIGNED', 'IN_PROGRESS', 'EXTERNAL_SERVICE', 'RESOLVED', 'CLOSED'
);
CREATE TYPE public.gate_pass_purpose AS ENUM ('EXTERNAL_REPAIR', 'CALIBRATION', 'DEMO_RETURN');
CREATE TYPE public.gate_pass_status AS ENUM ('OUTWARD', 'RETURNED');
CREATE TYPE public.calibration_status AS ENUM ('VALID', 'DUE_SOON', 'OVERDUE');
CREATE TYPE public.spare_txn_type AS ENUM ('STOCK_IN', 'ISSUED_TO_TICKET', 'ADJUSTMENT');
CREATE TYPE public.asset_transfer_status AS ENUM (
  'PENDING_HANDOVER', 'PENDING_RECEIPT', 'COMPLETED', 'CANCELLED'
);
CREATE TYPE public.shift_name AS ENUM ('MORNING', 'EVENING', 'NIGHT', 'FULL_DAY');
CREATE TYPE public.decommission_status AS ENUM ('PENDING_APPROVAL', 'CONDEMNED', 'DISPOSED');
CREATE TYPE public.audit_action AS ENUM (
  'CREATE', 'UPDATE', 'STATUS_CHANGE', 'APPROVE', 'REJECT', 'TRANSFER', 'SOFT_DELETE'
);

-- -----------------------------------------------------------------------------
-- 2. MASTER & ORGANIZATION TABLES
-- -----------------------------------------------------------------------------

-- 1/23
CREATE TABLE public.hospitals (
  hospital_id  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  code         varchar(20) NOT NULL,
  address      text,
  city         varchar(100),
  state        varchar(100),
  is_active    boolean NOT NULL DEFAULT true,
  is_deleted   boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hospitals_code_key UNIQUE (code)
);

-- 2/23
CREATE TABLE public.buildings_locations (
  location_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id       uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  building_name     varchar(150) NOT NULL,
  floor             varchar(50),
  room_ward_name    varchar(150),
  is_deleted        boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- 3/23
CREATE TABLE public.departments (
  department_id  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id    uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  dept_code      varchar(10) NOT NULL,          -- e.g. CAR, MED, NEU
  dept_name      varchar(150) NOT NULL,
  hod_user_id    uuid,                          -- FK added after users exists
  is_deleted     boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- 4/23
CREATE TABLE public.users (
  user_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id    uuid UNIQUE,                  -- -> auth.users(id), null until linked
  hospital_id     uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  department_id   uuid REFERENCES public.departments(department_id),
  full_name       varchar(150) NOT NULL,
  email           varchar(255) NOT NULL,
  mobile          varchar(20),
  designation     varchar(100),
  role            public.user_role NOT NULL,
  is_active       boolean NOT NULL DEFAULT true,
  last_login_at   timestamptz,
  is_deleted      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_key UNIQUE (email)
);

-- Circular reference departments <-> users, resolved as a deferred FK.
ALTER TABLE public.departments
  ADD CONSTRAINT departments_hod_user_fkey
  FOREIGN KEY (hod_user_id) REFERENCES public.users(user_id)
  DEFERRABLE INITIALLY DEFERRED;

-- 5/23
CREATE TABLE public.master_equipment_catalog (
  catalog_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id             uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  equipment_name          varchar(200) NOT NULL,
  generic_name            varchar(200),
  model_no                varchar(100),
  manufacturer            varchar(150),
  asset_category          public.asset_category NOT NULL DEFAULT 'EQUIPMENT',
  default_risk_level      public.risk_level NOT NULL DEFAULT 'MEDIUM',
  expected_lifespan_years integer CHECK (expected_lifespan_years > 0),
  is_deleted              boolean NOT NULL DEFAULT false,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

-- 6/23
CREATE TABLE public.vendors_agencies (
  vendor_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id     uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  vendor_name     varchar(200) NOT NULL,
  vendor_type     public.vendor_type NOT NULL,
  contact_person  varchar(150),
  email           varchar(255),
  phone           varchar(20),
  address         text,
  is_deleted      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- 7/23
CREATE TABLE public.custom_field_definitions (
  field_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id   uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  field_key     varchar(100) NOT NULL,
  field_label   varchar(150) NOT NULL,
  field_type    public.custom_field_type NOT NULL,
  options_json  jsonb,
  is_required   boolean NOT NULL DEFAULT false,
  is_deleted    boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. PROCUREMENT & FINANCE (created before assets to satisfy asset FKs)
-- -----------------------------------------------------------------------------

-- 8/23
CREATE TABLE public.equipment_indents (
  indent_id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id             uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  indent_no               varchar(30) NOT NULL,
  department_id           uuid NOT NULL REFERENCES public.departments(department_id),
  catalog_id              uuid NOT NULL REFERENCES public.master_equipment_catalog(catalog_id),
  requested_by            uuid NOT NULL REFERENCES public.users(user_id),
  quantity                integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  funding_category        public.funding_category NOT NULL,
  approx_cost             numeric(12,2) CHECK (approx_cost >= 0),
  justification           text,
  supporting_doc_url      text,
  status                  public.indent_status NOT NULL DEFAULT 'PENDING_HOD',
  hod_approved_by         uuid REFERENCES public.users(user_id),
  hod_approved_at         timestamptz,
  principal_approved_by   uuid REFERENCES public.users(user_id),
  principal_approved_at   timestamptz,
  rejection_remarks       text,
  is_deleted              boolean NOT NULL DEFAULT false,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT equipment_indents_indent_no_key UNIQUE (indent_no)
);

-- 9/23
CREATE TABLE public.purchase_orders (
  po_id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id       uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  indent_id         uuid NOT NULL REFERENCES public.equipment_indents(indent_id),
  vendor_id         uuid NOT NULL REFERENCES public.vendors_agencies(vendor_id),
  po_number         varchar(40) NOT NULL,
  po_date           date NOT NULL,
  total_amount      numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  po_document_url   text,
  uploaded_by       uuid NOT NULL REFERENCES public.users(user_id),
  is_deleted        boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT purchase_orders_po_number_key UNIQUE (po_number)
);

-- -----------------------------------------------------------------------------
-- 4. CENTRAL ASSET MASTER
-- -----------------------------------------------------------------------------

-- 10/23
CREATE TABLE public.assets (
  asset_id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id               uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  permanent_asset_code      varchar(50) NOT NULL,          -- immutable, e.g. CAR0028800
  qr_code_payload           text,
  catalog_id                uuid NOT NULL REFERENCES public.master_equipment_catalog(catalog_id),
  indent_id                 uuid REFERENCES public.equipment_indents(indent_id),
  po_id                     uuid REFERENCES public.purchase_orders(po_id),
  vendor_id                 uuid REFERENCES public.vendors_agencies(vendor_id),
  current_department_id     uuid NOT NULL REFERENCES public.departments(department_id),
  current_location_id       uuid REFERENCES public.buildings_locations(location_id),
  asset_category            public.asset_category NOT NULL,
  serial_number             varchar(100),
  purchase_cost             numeric(12,2) CHECK (purchase_cost >= 0),
  installation_date         date,
  risk_level                public.risk_level NOT NULL DEFAULT 'MEDIUM',
  pm_frequency_per_month    integer CHECK (pm_frequency_per_month IN (1, 2, 4)),
  calibration_required      boolean NOT NULL DEFAULT false,
  calibration_cycle_months  integer CHECK (calibration_cycle_months > 0),
  warranty_start_date       date,
  warranty_end_date         date,
  amc_cmc_type              public.amc_cmc_type NOT NULL DEFAULT 'NONE',
  amc_cmc_end_date          date,
  insurance_policy_no       varchar(100),
  insurance_expiry_date     date,
  operational_status        public.operational_status NOT NULL DEFAULT 'ACTIVE',
  custom_attributes         jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_verified               boolean NOT NULL DEFAULT false,
  verified_by               uuid REFERENCES public.users(user_id),
  is_deleted                boolean NOT NULL DEFAULT false,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assets_permanent_asset_code_key UNIQUE (permanent_asset_code)
);

-- 11/23
CREATE TABLE public.asset_payments (
  payment_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id      uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  po_id            uuid NOT NULL REFERENCES public.purchase_orders(po_id),
  asset_id         uuid REFERENCES public.assets(asset_id),
  milestone_label  varchar(100),
  amount_paid      numeric(12,2) NOT NULL CHECK (amount_paid >= 0),
  payment_date     date NOT NULL,
  payment_mode     varchar(50),
  reference_no     varchar(100),
  payment_status   public.payment_status NOT NULL DEFAULT 'PENDING',
  recorded_by      uuid NOT NULL REFERENCES public.users(user_id),
  is_deleted       boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 5. MAINTENANCE, CALIBRATION & SPARES
-- -----------------------------------------------------------------------------

-- 12/23
CREATE TABLE public.pm_schedules (
  schedule_id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id     uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  asset_id        uuid NOT NULL REFERENCES public.assets(asset_id),
  scheduled_date  date NOT NULL,
  status          public.pm_schedule_status NOT NULL DEFAULT 'SCHEDULED',
  assigned_to     uuid REFERENCES public.users(user_id),
  is_deleted      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- 13/23
CREATE TABLE public.pm_logs (
  pm_log_id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id          uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  schedule_id          uuid NOT NULL REFERENCES public.pm_schedules(schedule_id),
  asset_id             uuid NOT NULL REFERENCES public.assets(asset_id),
  performed_by         uuid NOT NULL REFERENCES public.users(user_id),
  performed_at         timestamptz NOT NULL DEFAULT now(),
  checklist_summary    jsonb,
  remarks              text,
  fault_detected       boolean NOT NULL DEFAULT false,
  generated_ticket_id  uuid,                    -- FK to breakdown_tickets added later
  is_deleted           boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- 14/23
CREATE TABLE public.breakdown_tickets (
  ticket_id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id                uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  ticket_no                  varchar(30) NOT NULL,
  asset_id                   uuid NOT NULL REFERENCES public.assets(asset_id),
  department_id              uuid NOT NULL REFERENCES public.departments(department_id),
  reported_by                uuid NOT NULL REFERENCES public.users(user_id),
  assigned_to                uuid REFERENCES public.users(user_id),
  priority                   public.ticket_priority NOT NULL DEFAULT 'NORMAL',
  fault_description          text NOT NULL,
  status                     public.ticket_status NOT NULL DEFAULT 'OPEN',
  vendor_communication_notes text,
  resolution_notes           text,
  downtime_hours             numeric(8,2) CHECK (downtime_hours >= 0),
  reported_at                timestamptz NOT NULL DEFAULT now(),
  resolved_at                timestamptz,
  closed_by                  uuid REFERENCES public.users(user_id),
  closed_at                  timestamptz,
  is_deleted                 boolean NOT NULL DEFAULT false,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT breakdown_tickets_ticket_no_key UNIQUE (ticket_no)
);

ALTER TABLE public.pm_logs
  ADD CONSTRAINT pm_logs_generated_ticket_fkey
  FOREIGN KEY (generated_ticket_id) REFERENCES public.breakdown_tickets(ticket_id);

-- 15/23
CREATE TABLE public.gate_passes (
  gate_pass_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id          uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  gate_pass_no         varchar(30) NOT NULL,
  asset_id             uuid NOT NULL REFERENCES public.assets(asset_id),
  ticket_id            uuid REFERENCES public.breakdown_tickets(ticket_id),
  vendor_id            uuid NOT NULL REFERENCES public.vendors_agencies(vendor_id),
  purpose              public.gate_pass_purpose NOT NULL,
  outward_date         timestamptz NOT NULL DEFAULT now(),
  expected_return_date date,
  inward_date          timestamptz,
  issued_by            uuid NOT NULL REFERENCES public.users(user_id),
  status               public.gate_pass_status NOT NULL DEFAULT 'OUTWARD',
  is_deleted           boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gate_passes_gate_pass_no_key UNIQUE (gate_pass_no)
);

-- 16/23
CREATE TABLE public.calibration_records (
  calibration_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id      uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  asset_id         uuid NOT NULL REFERENCES public.assets(asset_id),
  agency_id        uuid REFERENCES public.vendors_agencies(vendor_id),
  calibrated_date  date NOT NULL,
  next_due_date    date,
  certificate_no   varchar(100),
  certificate_url  text,
  status           public.calibration_status NOT NULL DEFAULT 'VALID',
  logged_by        uuid NOT NULL REFERENCES public.users(user_id),
  is_deleted       boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- 17/23
CREATE TABLE public.spares_inventory (
  spare_id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id             uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  spare_code              varchar(50) NOT NULL,
  spare_name              varchar(200) NOT NULL,
  compatible_catalog_id   uuid REFERENCES public.master_equipment_catalog(catalog_id),
  current_stock           integer NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  reorder_level           integer NOT NULL DEFAULT 5 CHECK (reorder_level >= 0),
  unit_cost               numeric(10,2) CHECK (unit_cost >= 0),
  is_deleted              boolean NOT NULL DEFAULT false,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT spares_inventory_spare_code_key UNIQUE (spare_code)
);

-- 18/23
CREATE TABLE public.spare_transactions (
  spare_txn_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id    uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  spare_id       uuid NOT NULL REFERENCES public.spares_inventory(spare_id),
  ticket_id      uuid REFERENCES public.breakdown_tickets(ticket_id),
  txn_type       public.spare_txn_type NOT NULL,
  quantity       integer NOT NULL CHECK (quantity <> 0),   -- ADJUSTMENT may be negative
  transacted_by  uuid NOT NULL REFERENCES public.users(user_id),
  transacted_at  timestamptz NOT NULL DEFAULT now(),
  remarks        text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 6. UTILIZATION, RELOCATION, DISPOSAL & AUDIT
-- -----------------------------------------------------------------------------

-- 19/23
CREATE TABLE public.asset_transfers (
  transfer_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id         uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  asset_id            uuid NOT NULL REFERENCES public.assets(asset_id),
  from_department_id  uuid NOT NULL REFERENCES public.departments(department_id),
  to_department_id    uuid NOT NULL REFERENCES public.departments(department_id),
  from_location_id    uuid REFERENCES public.buildings_locations(location_id),
  to_location_id      uuid REFERENCES public.buildings_locations(location_id),
  initiated_by        uuid NOT NULL REFERENCES public.users(user_id),
  from_hod_ack_by     uuid REFERENCES public.users(user_id),
  from_hod_ack_at     timestamptz,
  to_hod_ack_by       uuid REFERENCES public.users(user_id),
  to_hod_ack_at       timestamptz,
  transfer_status     public.asset_transfer_status NOT NULL DEFAULT 'PENDING_HANDOVER',
  transfer_reason     text,
  effective_from      timestamptz NOT NULL DEFAULT now(),
  effective_to        timestamptz,
  is_deleted          boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- 20/23
CREATE TABLE public.daily_utilization_logs (
  utilization_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id          uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  asset_id             uuid NOT NULL REFERENCES public.assets(asset_id),
  department_id        uuid NOT NULL REFERENCES public.departments(department_id),
  log_date             date NOT NULL DEFAULT CURRENT_DATE,
  shift_name           public.shift_name NOT NULL,
  operating_hours      numeric(5,2) CHECK (operating_hours >= 0 AND operating_hours <= 24),
  cases_or_scans_count integer NOT NULL DEFAULT 0 CHECK (cases_or_scans_count >= 0),
  logged_by            uuid NOT NULL REFERENCES public.users(user_id),
  remarks              text,
  is_deleted           boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- 21/23
CREATE TABLE public.decommissioning_records (
  decommission_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id          uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  asset_id             uuid NOT NULL REFERENCES public.assets(asset_id),
  initiated_by         uuid NOT NULL REFERENCES public.users(user_id),
  reason               text NOT NULL,
  condemnation_doc_url text,
  approved_by          uuid REFERENCES public.users(user_id),
  approved_at          timestamptz,
  status               public.decommission_status NOT NULL DEFAULT 'PENDING_APPROVAL',
  disposal_date        date,
  disposal_method      varchar(100),
  scrap_value          numeric(12,2) CHECK (scrap_value >= 0),
  is_deleted           boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- 22/23
CREATE TABLE public.audit_logs (
  audit_id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id     uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  actor_user_id   uuid REFERENCES public.users(user_id),
  entity_table    varchar(100) NOT NULL,
  entity_id       uuid NOT NULL,
  action_type     public.audit_action NOT NULL,
  old_values      jsonb,
  new_values      jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- 23/23
CREATE TABLE public.notifications_alerts (
  notification_id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id        uuid NOT NULL REFERENCES public.hospitals(hospital_id),
  recipient_user_id  uuid REFERENCES public.users(user_id),
  recipient_role     varchar(50),
  title              varchar(200) NOT NULL,
  message            text NOT NULL,
  entity_table       varchar(100),
  entity_id          uuid,
  is_read            boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 7. INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX buildings_locations_hospital_idx ON public.buildings_locations (hospital_id, is_deleted);
CREATE UNIQUE INDEX departments_hospital_dept_code_uidx
  ON public.departments (hospital_id, dept_code) WHERE NOT is_deleted;
CREATE INDEX departments_hospital_idx ON public.departments (hospital_id, is_deleted);
CREATE INDEX users_hospital_idx ON public.users (hospital_id, is_deleted);
CREATE INDEX users_department_idx ON public.users (department_id);
CREATE INDEX users_auth_user_idx ON public.users (auth_user_id) WHERE auth_user_id IS NOT NULL;
CREATE INDEX catalog_hospital_idx ON public.master_equipment_catalog (hospital_id, is_deleted);
CREATE INDEX catalog_category_idx ON public.master_equipment_catalog (asset_category);
CREATE INDEX vendors_hospital_idx ON public.vendors_agencies (hospital_id, is_deleted);
CREATE UNIQUE INDEX custom_fields_hospital_key_uidx
  ON public.custom_field_definitions (hospital_id, field_key) WHERE NOT is_deleted;
CREATE INDEX indents_hospital_status_idx ON public.equipment_indents (hospital_id, status, is_deleted);
CREATE INDEX indents_department_idx ON public.equipment_indents (department_id);
CREATE INDEX purchase_orders_hospital_idx ON public.purchase_orders (hospital_id, is_deleted);
CREATE INDEX purchase_orders_vendor_idx ON public.purchase_orders (vendor_id);
CREATE INDEX assets_hospital_status_idx ON public.assets (hospital_id, operational_status, is_deleted);
CREATE INDEX assets_department_idx ON public.assets (current_department_id);
CREATE INDEX assets_catalog_idx ON public.assets (catalog_id);
CREATE INDEX assets_risk_idx ON public.assets (risk_level) WHERE NOT is_deleted;
CREATE INDEX asset_payments_po_idx ON public.asset_payments (po_id);
CREATE INDEX asset_payments_asset_idx ON public.asset_payments (asset_id);
CREATE INDEX pm_schedules_asset_date_idx ON public.pm_schedules (asset_id, scheduled_date);
CREATE INDEX pm_schedules_hospital_status_idx ON public.pm_schedules (hospital_id, status, is_deleted);
CREATE INDEX pm_schedules_due_idx ON public.pm_schedules (scheduled_date)
  WHERE status = 'SCHEDULED' AND NOT is_deleted;
CREATE INDEX pm_logs_asset_idx ON public.pm_logs (asset_id);
CREATE INDEX pm_logs_schedule_idx ON public.pm_logs (schedule_id);
CREATE INDEX tickets_hospital_status_idx ON public.breakdown_tickets (hospital_id, status, is_deleted);
CREATE INDEX tickets_asset_idx ON public.breakdown_tickets (asset_id);
CREATE INDEX tickets_department_idx ON public.breakdown_tickets (department_id);
CREATE INDEX tickets_assigned_idx ON public.breakdown_tickets (assigned_to);
CREATE INDEX gate_passes_hospital_status_idx ON public.gate_passes (hospital_id, status, is_deleted);
CREATE INDEX gate_passes_asset_idx ON public.gate_passes (asset_id);
CREATE INDEX calibration_asset_due_idx ON public.calibration_records (asset_id, next_due_date);
CREATE INDEX calibration_hospital_status_idx ON public.calibration_records (hospital_id, status, is_deleted);
CREATE INDEX spares_inventory_hospital_idx ON public.spares_inventory (hospital_id, is_deleted);
CREATE INDEX spare_txn_spare_idx ON public.spare_transactions (spare_id, transacted_at DESC);
CREATE INDEX spare_txn_ticket_idx ON public.spare_transactions (ticket_id);
CREATE INDEX transfers_asset_idx ON public.asset_transfers (asset_id);
CREATE INDEX transfers_hospital_status_idx ON public.asset_transfers (hospital_id, transfer_status, is_deleted);
CREATE UNIQUE INDEX utilization_asset_date_shift_uidx
  ON public.daily_utilization_logs (asset_id, log_date, shift_name) WHERE NOT is_deleted;
CREATE INDEX utilization_hospital_date_idx ON public.daily_utilization_logs (hospital_id, log_date, is_deleted);
CREATE INDEX decommission_asset_idx ON public.decommissioning_records (asset_id);
CREATE INDEX decommission_hospital_status_idx ON public.decommissioning_records (hospital_id, status, is_deleted);
CREATE INDEX audit_logs_hospital_time_idx ON public.audit_logs (hospital_id, created_at DESC);
CREATE INDEX audit_logs_entity_idx ON public.audit_logs (entity_table, entity_id);
CREATE INDEX notifications_user_unread_idx ON public.notifications_alerts (recipient_user_id, is_read);
CREATE INDEX notifications_hospital_time_idx ON public.notifications_alerts (hospital_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 8. GENERIC TRIGGER FUNCTIONS
-- -----------------------------------------------------------------------------

-- updated_at maintenance
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Hard deletes are structurally impossible (layer 3 of 3: no DELETE policy,
-- revoked DELETE privilege, and this trigger).
CREATE OR REPLACE FUNCTION public.prevent_hard_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Hard delete blocked on public.% — use is_deleted = true', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$;

-- audit_logs is append-only: no UPDATE, no DELETE.
CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % is not permitted', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

-- Applied to every mutable table (audit_logs excluded).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT t.table_name
      FROM information_schema.tables t
     WHERE t.table_schema = 'public'
       AND t.table_type = 'BASE TABLE'
       AND t.table_name <> 'audit_logs'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%1$s_updated_at ON public.%1$I', r.table_name);
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_updated_at BEFORE UPDATE ON public.%1$I
         FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', r.table_name);
  END LOOP;
END;
$$;

-- Applied to every public table except audit_logs (which gets a stricter guard).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT t.table_name
      FROM information_schema.tables t
     WHERE t.table_schema = 'public'
       AND t.table_type = 'BASE TABLE'
       AND t.table_name <> 'audit_logs'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%1$s_no_delete ON public.%1$I', r.table_name);
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_no_delete BEFORE DELETE ON public.%1$I
         FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete()', r.table_name);
  END LOOP;
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

-- -----------------------------------------------------------------------------
-- 9. BUSINESS TRIGGER 1 — spare stock ledger
--    STOCK_IN          -> current_stock + quantity
--    ISSUED_TO_TICKET  -> current_stock - quantity (fails on insufficient stock)
--    ADJUSTMENT        -> current_stock + quantity (signed correction)
--    Low-stock alert after any transaction leaves stock <= reorder_level.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_spare_transaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_stock integer;
  v_reorder integer;
  v_name varchar(200);
BEGIN
  IF NEW.quantity = 0 THEN
    RAISE EXCEPTION 'Spare transaction quantity cannot be zero';
  END IF;

  IF NEW.txn_type = 'ISSUED_TO_TICKET' AND NEW.quantity < 0 THEN
    RAISE EXCEPTION 'ISSUED_TO_TICKET quantity must be positive (got %)', NEW.quantity;
  END IF;
  IF NEW.txn_type = 'STOCK_IN' AND NEW.quantity < 0 THEN
    RAISE EXCEPTION 'STOCK_IN quantity must be positive (got %)', NEW.quantity;
  END IF;

  UPDATE public.spares_inventory
     SET current_stock = current_stock
                         + CASE NEW.txn_type WHEN 'ISSUED_TO_TICKET' THEN -NEW.quantity
                                             ELSE NEW.quantity END
   WHERE spare_id = NEW.spare_id
     AND (NEW.txn_type <> 'ISSUED_TO_TICKET' OR current_stock >= NEW.quantity)
  RETURNING current_stock, reorder_level, spare_name
       INTO v_stock, v_reorder, v_name;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Spare % not found or insufficient stock for % units (txn type %)',
      NEW.spare_id, NEW.quantity, NEW.txn_type
      USING ERRCODE = 'check_violation';
  END IF;

  -- Receipts never raise a low-stock alert; issues/corrections may.
  IF NEW.txn_type <> 'STOCK_IN' AND v_stock <= v_reorder THEN
    INSERT INTO public.notifications_alerts
      (hospital_id, recipient_role, title, message, entity_table, entity_id)
    VALUES
      (NEW.hospital_id, 'BME_ENGINEER',
       'Low stock: ' || v_name,
       format('%s is down to %s unit(s); reorder level is %s.',
              v_name, v_stock, v_reorder),
       'spares_inventory', NEW.spare_id);
  END IF;

  RETURN NULL;  -- AFTER trigger
END;
$$;

CREATE TRIGGER trg_spare_transactions_apply
  AFTER INSERT ON public.spare_transactions
  FOR EACH ROW EXECUTE FUNCTION public.apply_spare_transaction();

-- -----------------------------------------------------------------------------
-- 10. BUSINESS TRIGGER 2 — initial PM schedule generation
--     3 months forward; HIGH = 4/month, MEDIUM = 2/month, LOW = 1/month.
--     pm_frequency_per_month overrides the risk mapping when present.
--     Only ACTIVE, non-deleted assets get schedules.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_initial_pm_schedules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_freq integer;
  v_month integer;
  v_slot integer;
  v_day integer;
  v_date date;
  v_anchor date;
BEGIN
  IF NEW.is_deleted OR NEW.operational_status <> 'ACTIVE' THEN
    RETURN NULL;
  END IF;

  v_freq := COALESCE(
    NEW.pm_frequency_per_month,
    CASE NEW.risk_level
      WHEN 'HIGH'   THEN 4
      WHEN 'MEDIUM' THEN 2
      ELSE 1
    END
  );
  IF v_freq NOT IN (1, 2, 4) THEN
    v_freq := 1;
  END IF;

  v_anchor := COALESCE(NEW.installation_date, CURRENT_DATE);

  FOR v_month IN 0..2 LOOP
    FOR v_slot IN 0..(v_freq - 1) LOOP
      v_day := CASE v_freq
                 WHEN 4 THEN v_slot * 7        -- 0, 7, 14, 21
                 WHEN 2 THEN 14 + v_slot * 14  -- 14, 28
                 ELSE 28
               END;
      v_date := (date_trunc('month', v_anchor) + (v_month || ' month')::interval)::date + v_day;

      INSERT INTO public.pm_schedules (hospital_id, asset_id, scheduled_date, status)
      VALUES (NEW.hospital_id, NEW.asset_id, v_date, 'SCHEDULED');
    END LOOP;
  END LOOP;

  RETURN NULL;  -- AFTER trigger
END;
$$;

CREATE TRIGGER trg_assets_generate_pm
  AFTER INSERT ON public.assets
  FOR EACH ROW EXECUTE FUNCTION public.generate_initial_pm_schedules();

-- -----------------------------------------------------------------------------
-- 11. BUSINESS TRIGGER 3 — audit trail
--     Attached to assets, equipment_indents, breakdown_tickets,
--     asset_transfers, decommissioning_records.
--     SECURITY DEFINER so the INSERT into audit_logs is not blocked by RLS.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_entity_id uuid;
  v_action public.audit_action;
  v_actor uuid;
BEGIN
  v_new := to_jsonb(NEW);
  IF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
  END IF;

  v_entity_id := (v_new ->> TG_ARGV[0])::uuid;

  SELECT u.user_id INTO v_actor
    FROM public.users u
   WHERE u.auth_user_id = auth.uid()
   LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    v_action := CASE
                  WHEN TG_TABLE_NAME = 'asset_transfers' THEN 'TRANSFER'
                  ELSE 'CREATE'
                END;
  ELSIF COALESCE((v_new ->> 'is_deleted')::boolean, false)
        AND NOT COALESCE((v_old ->> 'is_deleted')::boolean, false) THEN
    v_action := 'SOFT_DELETE';
  ELSIF TG_TABLE_NAME = 'equipment_indents'
        AND v_new ->> 'status' = 'APPROVED_FOR_PURCHASE'
        AND v_old ->> 'status' IS DISTINCT FROM 'APPROVED_FOR_PURCHASE' THEN
    v_action := 'APPROVE';
  ELSIF TG_TABLE_NAME = 'equipment_indents'
        AND v_new ->> 'status' = 'REJECTED'
        AND v_old ->> 'status' IS DISTINCT FROM 'REJECTED' THEN
    v_action := 'REJECT';
  ELSIF (v_new ->> 'operational_status') IS DISTINCT FROM (v_old ->> 'operational_status')
        OR (v_new ->> 'status') IS DISTINCT FROM (v_old ->> 'status')
        OR (v_new ->> 'transfer_status') IS DISTINCT FROM (v_old ->> 'transfer_status') THEN
    v_action := 'STATUS_CHANGE';
  ELSE
    v_action := 'UPDATE';
  END IF;

  INSERT INTO public.audit_logs
    (hospital_id, actor_user_id, entity_table, entity_id, action_type, old_values, new_values)
  VALUES
    ((v_new ->> 'hospital_id')::uuid, v_actor, TG_TABLE_NAME, v_entity_id,
     v_action, v_old, v_new);

  RETURN NULL;  -- AFTER trigger
END;
$$;

CREATE TRIGGER trg_assets_audit
  AFTER INSERT OR UPDATE ON public.assets
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event('asset_id');

CREATE TRIGGER trg_equipment_indents_audit
  AFTER INSERT OR UPDATE ON public.equipment_indents
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event('indent_id');

CREATE TRIGGER trg_breakdown_tickets_audit
  AFTER INSERT OR UPDATE ON public.breakdown_tickets
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event('ticket_id');

CREATE TRIGGER trg_asset_transfers_audit
  AFTER INSERT OR UPDATE ON public.asset_transfers
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event('transfer_id');

CREATE TRIGGER trg_decommissioning_records_audit
  AFTER INSERT OR UPDATE ON public.decommissioning_records
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event('decommission_id');

-- -----------------------------------------------------------------------------
-- 12. ROW LEVEL SECURITY
--     Phase 1 resolution: the single active hospital identified by code.
--     Stage 2 replaces the function body with an auth.uid() -> users lookup;
--     every policy below calls this one function, so nothing else changes.
--     SECURITY DEFINER (owner postgres) prevents recursion through the
--     hospitals RLS policy.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_current_hospital_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT h.hospital_id
    FROM public.hospitals h
   WHERE h.code = 'GMCH-01'
     AND h.is_active
     AND NOT h.is_deleted
   LIMIT 1;
$$;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'hospitals', 'buildings_locations', 'departments', 'users',
    'master_equipment_catalog', 'vendors_agencies', 'custom_field_definitions',
    'assets', 'equipment_indents', 'purchase_orders', 'asset_payments',
    'pm_schedules', 'pm_logs', 'breakdown_tickets', 'gate_passes',
    'calibration_records', 'spares_inventory', 'asset_transfers',
    'daily_utilization_logs', 'decommissioning_records'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);

    EXECUTE format('DROP POLICY IF EXISTS hospital_scope_select ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY hospital_scope_select ON public.%I
         FOR SELECT TO authenticated
         USING (hospital_id = public.app_current_hospital_id() AND NOT is_deleted)', tbl);

    EXECUTE format('DROP POLICY IF EXISTS hospital_scope_insert ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY hospital_scope_insert ON public.%I
         FOR INSERT TO authenticated
         WITH CHECK (hospital_id = public.app_current_hospital_id())', tbl);

    EXECUTE format('DROP POLICY IF EXISTS hospital_scope_update ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY hospital_scope_update ON public.%I
         FOR UPDATE TO authenticated
         USING (hospital_id = public.app_current_hospital_id() AND NOT is_deleted)
         WITH CHECK (hospital_id = public.app_current_hospital_id())', tbl);
  END LOOP;
END;
$$;

-- audit_logs: read-only to clients. Rows are written by SECURITY DEFINER triggers.
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hospital_scope_select ON public.audit_logs;
CREATE POLICY hospital_scope_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (hospital_id = public.app_current_hospital_id());

-- notifications_alerts: read, acknowledge (is_read), and manual creation.
ALTER TABLE public.notifications_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hospital_scope_select ON public.notifications_alerts;
CREATE POLICY hospital_scope_select ON public.notifications_alerts
  FOR SELECT TO authenticated
  USING (hospital_id = public.app_current_hospital_id());
DROP POLICY IF EXISTS hospital_scope_insert ON public.notifications_alerts;
CREATE POLICY hospital_scope_insert ON public.notifications_alerts
  FOR INSERT TO authenticated
  WITH CHECK (hospital_id = public.app_current_hospital_id());
DROP POLICY IF EXISTS hospital_scope_update ON public.notifications_alerts;
CREATE POLICY hospital_scope_update ON public.notifications_alerts
  FOR UPDATE TO authenticated
  USING (hospital_id = public.app_current_hospital_id())
  WITH CHECK (hospital_id = public.app_current_hospital_id());

-- spare_transactions: append-only ledger. No UPDATE policy; stock columns
-- are only ever changed by the SECURITY DEFINER trigger.
ALTER TABLE public.spare_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hospital_scope_select ON public.spare_transactions;
CREATE POLICY hospital_scope_select ON public.spare_transactions
  FOR SELECT TO authenticated
  USING (hospital_id = public.app_current_hospital_id());
DROP POLICY IF EXISTS hospital_scope_insert ON public.spare_transactions;
CREATE POLICY hospital_scope_insert ON public.spare_transactions
  FOR INSERT TO authenticated
  WITH CHECK (hospital_id = public.app_current_hospital_id());

-- Layer 2 of the hard-delete block: privileges.
REVOKE DELETE ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE DELETE ON TABLES FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 13. STORAGE
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bmamms-documents',
  'bmamms-documents',
  false,
  52428800,  -- 50 MB
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Path convention: {hospital_id}/{entity_table}/{filename}
-- e.g. bmamms-documents/10000000-.../purchase_orders/PO-2026-0001.pdf
-- Guarded: some hosted projects restrict policy DDL on storage.objects.
DO $$
BEGIN
  BEGIN
    EXECUTE $p$DROP POLICY IF EXISTS bmamms_documents_select ON storage.objects$p$;
    EXECUTE $p$CREATE POLICY bmamms_documents_select ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'bmamms-documents'
        AND (storage.foldername(name))[1] = public.app_current_hospital_id()::text
      )$p$;

    EXECUTE $p$DROP POLICY IF EXISTS bmamms_documents_insert ON storage.objects$p$;
    EXECUTE $p$CREATE POLICY bmamms_documents_insert ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'bmamms-documents'
        AND (storage.foldername(name))[1] = public.app_current_hospital_id()::text
      )$p$;

    EXECUTE $p$DROP POLICY IF EXISTS bmamms_documents_update ON storage.objects$p$;
    EXECUTE $p$CREATE POLICY bmamms_documents_update ON storage.objects
      FOR UPDATE TO authenticated
      USING (
        bucket_id = 'bmamms-documents'
        AND (storage.foldername(name))[1] = public.app_current_hospital_id()::text
      )
      WITH CHECK (
        bucket_id = 'bmamms-documents'
        AND (storage.foldername(name))[1] = public.app_current_hospital_id()::text
      )$p$;

    EXECUTE $p$DROP POLICY IF EXISTS bmamms_documents_delete ON storage.objects$p$;
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'storage.objects policy setup skipped (%); add via dashboard if needed', SQLERRM;
  END;
END;
$$;
